import {
  backupFailure,
  backupFormatVersion,
  currentSchemaVersion,
  maxBackupArchiveBytes,
  maxBackupEntries,
} from '@/domain/entities/backup/backup';
import type {
  BackupAssetRow,
  BackupManifest,
  BackupMediaBlob,
  BackupMediaPort,
  BackupRepository,
  BackupResult,
  ExportInspection,
  MissingBackupAsset,
  ValidatedBackupPackage,
} from '@/domain/entities/backup/backup';

import { encodeUtf8, sha256Hex } from './sha256';
import {
  backupFileId,
  maxDataBytes,
  maxManifestBytes,
  validateBackupEntries,
} from './validation';
import { buildZipArchive, parseZipArchive } from './zip';
import type { ZipEntry } from './zip';

function formatFilename(now: Date) {
  const iso = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `gstudy-backup-${iso}.zip`;
}

/** Coordinates consistent local export inspection, archive creation, and staged restore. */
export function createBackup(
  repository: BackupRepository,
  mediaPort: BackupMediaPort,
  now: () => Date,
) {
  async function collectSnapshotAndMedia() {
    const snapshot = await repository.readSnapshot();
    if (snapshot.kind === 'left') return snapshot;
    const data = snapshot.value;
    const activeAssets = data.audioAssets.filter(
      asset => asset.deleted_at === null && asset.status === 'ready',
    );
    if (activeAssets.length + 2 > maxBackupEntries)
      return backupFailure('invalidArchive');
    const blobs: BackupMediaBlob[] = [];
    const missing: MissingBackupAsset[] = [];

    let mediaBytes = 0;
    for (const asset of activeAssets) {
      const fileId = backupFileId(asset);
      if (!fileId) return backupFailure('invalidData');
      const read = await mediaPort.readAudio(
        asset.kind,
        fileId,
        asset.byte_length,
        asset.checksum,
      );
      if (read.kind === 'right') {
        mediaBytes += read.value.byteLength;
        if (mediaBytes > maxBackupArchiveBytes)
          return backupFailure('invalidArchive');
        blobs.push({
          kind: asset.kind,
          fileId,
          archivePath: `media/${asset.relative_path}`,
          bytes: read.value,
        });
      } else {
        missing.push({
          id: asset.id,
          kind: asset.kind,
          relativePath: asset.relative_path,
        });
      }
    }

    const inspection: ExportInspection = {
      totalAssets: activeAssets.length,
      missingReferenceCount: missing.filter(item => item.kind === 'reference')
        .length,
      missingRecordingCount: missing.filter(item => item.kind === 'recording')
        .length,
      missingAssets: missing,
    };

    return { kind: 'right' as const, value: { data, blobs, inspection } };
  }

  let restoring = false;
  return {
    async inspectExport(): Promise<BackupResult<ExportInspection>> {
      const collected = await collectSnapshotAndMedia();
      return collected.kind === 'left'
        ? collected
        : { kind: 'right', value: collected.value.inspection };
    },

    async buildArchiveBytes(
      allowIncomplete: boolean,
    ): Promise<BackupResult<{ filename: string; bytes: Uint8Array }>> {
      const collected = await collectSnapshotAndMedia();
      if (collected.kind === 'left') return collected;
      const { data, blobs, inspection } = collected.value;
      if (inspection.missingAssets.length > 0 && !allowIncomplete) {
        return backupFailure('incompleteExport');
      }

      const missingIds = new Set(inspection.missingAssets.map(item => item.id));
      const adjustedAssets: BackupAssetRow[] = data.audioAssets.map(asset =>
        missingIds.has(asset.id) ? { ...asset, status: 'missing' } : asset,
      );
      const cleanData = {
        ...data,
        audioAssets: adjustedAssets,
        appSettings: {
          ...data.appSettings,
          ai_enabled: 0,
          provider_config_id: null,
        },
      };

      const dataBytes = encodeUtf8(JSON.stringify(cleanData));
      if (dataBytes.byteLength > maxDataBytes)
        return backupFailure('invalidArchive');
      const checksums: Record<string, string> = {
        'data.json': sha256Hex(dataBytes),
      };
      const entries: ZipEntry[] = [{ path: 'data.json', bytes: dataBytes }];

      for (const blob of blobs) {
        checksums[blob.archivePath] = sha256Hex(blob.bytes);
        entries.push({ path: blob.archivePath, bytes: blob.bytes });
      }

      const ownerId =
        typeof cleanData.localProfile.id === 'string'
          ? cleanData.localProfile.id
          : '';
      const manifest: BackupManifest = {
        formatVersion: backupFormatVersion,
        schemaVersion: currentSchemaVersion,
        exportedAt: now().toISOString(),
        ownerId,
        checksums,
      };
      const manifestBytes = encodeUtf8(JSON.stringify(manifest));
      if (manifestBytes.byteLength > maxManifestBytes)
        return backupFailure('invalidArchive');
      const archiveEntries = [
        { path: 'manifest.json', bytes: manifestBytes },
        ...entries,
      ];
      // ZIP STORE uses 76 bytes of headers plus two copies of each UTF-8 name.
      const archiveSize = archiveEntries.reduce(
        (size, entry) =>
          size +
          76 +
          2 * encodeUtf8(entry.path).byteLength +
          entry.bytes.byteLength,
        22,
      );
      if (archiveSize > maxBackupArchiveBytes) {
        return backupFailure('invalidArchive');
      }

      return {
        kind: 'right',
        value: {
          filename: formatFilename(now()),
          bytes: buildZipArchive(archiveEntries),
        },
      };
    },

    async exportArchive(
      allowIncomplete: boolean,
    ): Promise<BackupResult<{ exported: boolean; filename: string }>> {
      const built = await this.buildArchiveBytes(allowIncomplete);
      if (built.kind === 'left') return built;
      const exported = await mediaPort.exportArchive(
        built.value.filename,
        built.value.bytes,
      );
      if (exported.kind === 'left') return exported;
      return {
        kind: 'right',
        value: {
          exported: exported.value,
          filename: built.value.filename,
        },
      };
    },

    inspectArchiveBytes(
      archiveBytes: Uint8Array,
    ): BackupResult<ValidatedBackupPackage> {
      const unpacked = parseZipArchive(archiveBytes);
      if (unpacked.kind === 'left') return unpacked;
      return validateBackupEntries(unpacked.value);
    },

    async pickAndInspect(): Promise<
      BackupResult<ValidatedBackupPackage | null>
    > {
      const picked = await mediaPort.pickArchive();
      if (picked.kind === 'left') return picked;
      if (picked.value === null) return { kind: 'right', value: null };
      return this.inspectArchiveBytes(picked.value);
    },

    async restorePackage(
      pkg: ValidatedBackupPackage,
    ): Promise<BackupResult<void>> {
      if (restoring) return backupFailure('storage');
      restoring = true;
      try {
        const existing = await repository.readSnapshot();
        if (existing.kind === 'left') return existing;
        const previous = existing.value.audioAssets;
        const livePaths = new Map(
          previous.map(row => [row.relative_path, row]),
        );
        const reserved = new Set([
          ...previous.flatMap(row => [row.id, backupFileId(row)]),
          ...pkg.data.audioAssets.flatMap(row => [row.id, backupFileId(row)]),
        ]);
        const replacements = new Map<string, BackupAssetRow>();
        const recordingIds = new Map<string, string>();
        const importedPaths = new Map(
          pkg.data.audioAssets.map(row => [`media/${row.relative_path}`, row]),
        );
        const writes: BackupMediaBlob[] = [];

        // Plan all writes before touching media. Existing live files are never overwritten.
        for (const blob of pkg.media) {
          const incoming = importedPaths.get(blob.archivePath);
          if (!incoming) return backupFailure('invalidData');
          const live = livePaths.get(incoming.relative_path);
          if (!live) {
            writes.push(blob);
            continue;
          }
          if (
            live.checksum === incoming.checksum &&
            live.byte_length === incoming.byte_length
          ) {
            const checked = await mediaPort.readAudio(
              blob.kind,
              blob.fileId,
              incoming.byte_length,
              incoming.checksum,
            );
            if (checked.kind === 'right') continue;
          }
          let fileId: string;
          let salt = 0;
          do {
            const hash = sha256Hex(
              encodeUtf8(
                JSON.stringify([blob.archivePath, incoming.checksum, salt++]),
              ),
            );
            fileId = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(
              13,
              16,
            )}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
          } while (reserved.has(fileId));
          reserved.add(fileId);
          const recording = blob.kind === 'recording';
          const path = recording
            ? `recordings/${fileId}.m4a`
            : `reference-audio/${fileId}.wav`;
          replacements.set(incoming.id, {
            ...incoming,
            id: recording ? fileId : incoming.id,
            relative_path: path,
          });
          if (recording) recordingIds.set(incoming.id, fileId);
          writes.push({ ...blob, fileId, archivePath: `media/${path}` });
        }

        const data = {
          ...pkg.data,
          audioAssets: pkg.data.audioAssets.map(
            row => replacements.get(row.id) ?? row,
          ),
          recordingDrafts: pkg.data.recordingDrafts.map(row =>
            typeof row.audio_asset_id === 'string' &&
            recordingIds.has(row.audio_asset_id)
              ? { ...row, audio_asset_id: recordingIds.get(row.audio_asset_id) }
              : row,
          ),
          practiceAttempts: pkg.data.practiceAttempts.map(row =>
            typeof row.recording_asset_id === 'string' &&
            recordingIds.has(row.recording_asset_id)
              ? {
                  ...row,
                  recording_asset_id: recordingIds.get(row.recording_asset_id),
                }
              : row,
          ),
        };
        const retainedPaths = new Set(
          data.audioAssets.map(row => row.relative_path),
        );
        const staged: BackupMediaBlob[] = [];
        try {
          for (const blob of writes) {
            staged.push(blob);
            const result = await mediaPort.writeAudio(
              blob.kind,
              blob.fileId,
              blob.bytes,
            );
            if (result.kind === 'left') return result;
          }
          const restored = await repository.restoreSnapshot(data);
          if (restored.kind === 'left') return restored;
          staged.length = 0;
        } finally {
          for (const blob of staged)
            await mediaPort.removeAudio(blob.kind, blob.fileId);
        }

        for (const oldAsset of previous) {
          if (retainedPaths.has(oldAsset.relative_path)) continue;
          const fileId = backupFileId(oldAsset);
          if (fileId) await mediaPort.removeAudio(oldAsset.kind, fileId);
        }
        return { kind: 'right', value: undefined };
      } finally {
        restoring = false;
      }
    },
  };
}
