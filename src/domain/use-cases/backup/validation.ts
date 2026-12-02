import { sampleAudioMaxBytes } from '@/domain/entities/audio/sample-audio';
import {
  backupFailure,
  backupFormatVersion,
  currentSchemaVersion,
} from '@/domain/entities/backup/backup';
import type {
  BackupAssetRow,
  BackupData,
  BackupManifest,
  BackupMediaBlob,
  BackupPreview,
  BackupResult,
  ValidatedBackupPackage,
} from '@/domain/entities/backup/backup';
import { isThemeMode } from '@/domain/entities/local-profile/theme-mode';
import {
  defaultHighlightColor,
  isHighlightColor,
  readingFontSizes,
  readingLineSpacings,
} from '@/domain/entities/reader/reader';
import { recordingMaxBytes } from '@/domain/entities/recording/recording';

import { decodeUtf8Strict, sha256Hex } from './sha256';
import type { ZipEntry } from './zip';

const uuidPattern = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const shaPattern = /^[a-f0-9]{64}$/;
const mediaEntryPattern =
  /^media\/(reference-audio\/([a-f0-9-]+)\.wav|recordings\/([a-f0-9-]+)\.m4a)$/;
export const maxManifestBytes = 64 * 1024;
export const maxDataBytes = 32 * 1024 * 1024;

/** Resolves the physical file ID separately from the stable SQLite row ID. */
export function backupFileId(
  asset: Pick<BackupAssetRow, 'kind' | 'id' | 'relative_path'>,
) {
  const match = mediaEntryPattern.exec(`media/${asset.relative_path}`);
  const fileId = asset.kind === 'reference' ? match?.[2] : match?.[3];
  return fileId &&
    uuidPattern.test(fileId) &&
    (asset.kind === 'reference' || fileId === asset.id)
    ? fileId
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function recordArray(value: unknown): Record<string, unknown>[] | null {
  if (!Array.isArray(value)) return null;
  return value.every(isRecord) ? value : null;
}

function parseJsonEntry(
  entry: ZipEntry,
  maxBytes: number,
): BackupResult<unknown> {
  if (entry.bytes.length === 0 || entry.bytes.length > maxBytes) {
    return backupFailure('invalidArchive');
  }
  const text = decodeUtf8Strict(entry.bytes);
  if (text === null) return backupFailure('invalidArchive');
  try {
    return { kind: 'right', value: JSON.parse(text) };
  } catch {
    return backupFailure('invalidArchive');
  }
}

function validateManifest(raw: unknown): BackupResult<BackupManifest> {
  if (!isRecord(raw)) return backupFailure('invalidArchive');
  const { formatVersion, schemaVersion, exportedAt, ownerId, checksums } = raw;
  if (
    typeof formatVersion !== 'number' ||
    !Number.isSafeInteger(formatVersion) ||
    typeof schemaVersion !== 'number' ||
    !Number.isSafeInteger(schemaVersion)
  ) {
    return backupFailure('invalidArchive');
  }
  if (
    formatVersion !== backupFormatVersion ||
    schemaVersion !== currentSchemaVersion
  ) {
    return backupFailure('unsupportedVersion');
  }
  if (
    typeof exportedAt !== 'string' ||
    Number.isNaN(Date.parse(exportedAt)) ||
    typeof ownerId !== 'string' ||
    !uuidPattern.test(ownerId) ||
    !isRecord(checksums)
  ) {
    return backupFailure('invalidData');
  }
  const cleanChecksums: Record<string, string> = {};
  for (const [key, value] of Object.entries(checksums)) {
    if (
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype' ||
      typeof value !== 'string' ||
      !shaPattern.test(value)
    ) {
      return backupFailure('invalidData');
    }
    cleanChecksums[key] = value;
  }
  return {
    kind: 'right',
    value: {
      formatVersion,
      schemaVersion,
      exportedAt,
      ownerId,
      checksums: cleanChecksums,
    },
  };
}

function validateAssetRow(
  row: Record<string, unknown>,
  ownerId: string,
): row is BackupAssetRow {
  const {
    id,
    owner_id,
    kind,
    relative_path,
    byte_length,
    duration_ms,
    status,
    checksum,
    deleted_at,
  } = row;
  if (
    typeof id !== 'string' ||
    !uuidPattern.test(id) ||
    owner_id !== ownerId ||
    (kind !== 'reference' && kind !== 'recording') ||
    typeof relative_path !== 'string' ||
    typeof byte_length !== 'number' ||
    !Number.isSafeInteger(byte_length) ||
    byte_length < 1 ||
    typeof duration_ms !== 'number' ||
    !Number.isSafeInteger(duration_ms) ||
    duration_ms < 1 ||
    (status !== 'ready' && status !== 'missing') ||
    typeof checksum !== 'string' ||
    !shaPattern.test(checksum) ||
    (deleted_at !== null && typeof deleted_at !== 'string')
  ) {
    return false;
  }
  const cap = kind === 'reference' ? sampleAudioMaxBytes : recordingMaxBytes;
  return (
    backupFileId({ kind, id, relative_path }) !== null && byte_length <= cap
  );
}

function validateData(raw: unknown, ownerId: string): BackupResult<BackupData> {
  if (!isRecord(raw)) return backupFailure('invalidData');
  if (!isRecord(raw.localProfile) || !isRecord(raw.appSettings)) {
    return backupFailure('invalidData');
  }
  if (
    raw.localProfile.id !== ownerId ||
    typeof raw.localProfile.created_at !== 'string'
  ) {
    return backupFailure('invalidData');
  }
  const arrayKeys = [
    'languageProfiles',
    'materials',
    'segments',
    'readingProgress',
    'annotations',
    'vocabulary',
    'vocabularySenses',
    'vocabularyOccurrences',
    'reviewCards',
    'reviewLogs',
    'translations',
    'audioAssets',
    'recordingDrafts',
    'practiceSessions',
    'practiceAttempts',
    'assessments',
    'mistakes',
  ] as const;

  const parsedArrays: Record<string, Record<string, unknown>[]> = {};
  for (const key of arrayKeys) {
    const arr = recordArray(raw[key]);
    if (!arr) return backupFailure('invalidData');
    for (const row of arr) {
      if (row.owner_id !== ownerId) return backupFailure('invalidData');
    }
    parsedArrays[key] = arr;
  }

  if (parsedArrays.languageProfiles.length === 0) {
    return backupFailure('invalidData');
  }
  for (const profile of parsedArrays.languageProfiles) {
    const goal = profile.daily_review_goal;
    if (
      typeof goal !== 'number' ||
      !Number.isSafeInteger(goal) ||
      goal < 1 ||
      goal > 100
    ) {
      return backupFailure('invalidData');
    }
  }

  const settings = raw.appSettings;
  if (
    settings.owner_id !== ownerId ||
    !isThemeMode(settings.theme_mode) ||
    typeof settings.reading_font_size !== 'number' ||
    !readingFontSizes.includes(
      settings.reading_font_size as (typeof readingFontSizes)[number],
    ) ||
    typeof settings.reading_line_spacing !== 'string' ||
    !readingLineSpacings.includes(
      settings.reading_line_spacing as (typeof readingLineSpacings)[number],
    )
  ) {
    return backupFailure('invalidData');
  }

  // Credentials and gateway configs must never be imported from a backup.
  const sanitizedSettings: Record<string, unknown> = {
    ...settings,
    ai_enabled: 0,
    provider_config_id: null,
  };

  const audioAssets: BackupAssetRow[] = [];
  const paths = new Set<string>();
  const ids = new Set<string>();
  for (const row of parsedArrays.audioAssets) {
    if (
      !validateAssetRow(row, ownerId) ||
      paths.has(row.relative_path) ||
      ids.has(row.id)
    ) {
      return backupFailure('invalidData');
    }
    paths.add(row.relative_path);
    ids.add(row.id);
    audioAssets.push(row);
  }

  const normalizedAnnotations = parsedArrays.annotations.map(row => ({
    ...row,
    color: isHighlightColor(row.color) ? row.color : defaultHighlightColor,
  }));

  return {
    kind: 'right',
    value: {
      localProfile: raw.localProfile,
      languageProfiles: parsedArrays.languageProfiles,
      appSettings: sanitizedSettings,
      materials: parsedArrays.materials,
      segments: parsedArrays.segments,
      readingProgress: parsedArrays.readingProgress,
      annotations: normalizedAnnotations,
      vocabulary: parsedArrays.vocabulary,
      vocabularySenses: parsedArrays.vocabularySenses,
      vocabularyOccurrences: parsedArrays.vocabularyOccurrences,
      reviewCards: parsedArrays.reviewCards,
      reviewLogs: parsedArrays.reviewLogs,
      translations: parsedArrays.translations,
      audioAssets,
      recordingDrafts: parsedArrays.recordingDrafts,
      practiceSessions: parsedArrays.practiceSessions,
      practiceAttempts: parsedArrays.practiceAttempts,
      assessments: parsedArrays.assessments,
      mistakes: parsedArrays.mistakes,
    },
  };
}

/** Validates an unpacked ZIP archive against manifest, checksums, paths, and data schema. */
export function validateBackupEntries(
  entries: ZipEntry[],
): BackupResult<ValidatedBackupPackage> {
  const byPath = new Map<string, ZipEntry>();
  for (const entry of entries) {
    if (
      entry.path !== 'manifest.json' &&
      entry.path !== 'data.json' &&
      !mediaEntryPattern.test(entry.path)
    ) {
      return backupFailure('unsafePath');
    }
    byPath.set(entry.path, entry);
  }

  const manifestEntry = byPath.get('manifest.json');
  const dataEntry = byPath.get('data.json');
  if (!manifestEntry || !dataEntry) {
    return backupFailure('invalidArchive');
  }

  const parsedManifest = parseJsonEntry(manifestEntry, maxManifestBytes);
  if (parsedManifest.kind === 'left') return parsedManifest;
  const manifestResult = validateManifest(parsedManifest.value);
  if (manifestResult.kind === 'left') return manifestResult;
  const manifest = manifestResult.value;

  // Every non-manifest entry must appear in checksums, and vice versa.
  const expectedEntries = Object.keys(manifest.checksums);
  if (expectedEntries.length !== byPath.size - 1) {
    return backupFailure('checksumMismatch');
  }
  for (const [path, entry] of byPath.entries()) {
    if (path === 'manifest.json') continue;
    const expectedHash = manifest.checksums[path];
    if (!expectedHash || sha256Hex(entry.bytes) !== expectedHash) {
      return backupFailure('checksumMismatch');
    }
  }

  const parsedData = parseJsonEntry(dataEntry, maxDataBytes);
  if (parsedData.kind === 'left') return parsedData;
  const dataResult = validateData(parsedData.value, manifest.ownerId);
  if (dataResult.kind === 'left') return dataResult;
  const data = dataResult.value;

  const media: BackupMediaBlob[] = [];
  let missingMediaCount = 0;

  for (const asset of data.audioAssets) {
    if (asset.deleted_at !== null) continue;
    if (asset.status === 'missing') {
      missingMediaCount++;
      continue;
    }
    const archivePath = `media/${asset.relative_path}`;
    const blob = byPath.get(archivePath);
    if (
      !blob ||
      blob.bytes.length !== asset.byte_length ||
      sha256Hex(blob.bytes) !== asset.checksum
    ) {
      return backupFailure('checksumMismatch');
    }
    const fileId = backupFileId(asset);
    if (!fileId) return backupFailure('invalidData');
    media.push({
      kind: asset.kind,
      fileId,
      archivePath,
      bytes: blob.bytes,
    });
  }

  const preview: BackupPreview = {
    formatVersion: manifest.formatVersion,
    schemaVersion: manifest.schemaVersion,
    exportedAt: manifest.exportedAt,
    ownerId: manifest.ownerId,
    materialsCount: data.materials.filter(row => row.deleted_at === null)
      .length,
    vocabularyCount: data.vocabulary.filter(row => row.deleted_at === null)
      .length,
    attemptsCount: data.practiceAttempts.filter(
      row => row.deleted_at === null && row.status === 'submitted',
    ).length,
    reviewLogsCount: data.reviewLogs.length,
    mistakesCount: data.mistakes.filter(row => row.deleted_at === null).length,
    mediaFilesCount: media.length,
    missingMediaCount,
  };

  return { kind: 'right', value: { manifest, data, media, preview } };
}
