import { sampleAudioMaxBytes } from '@/domain/entities/audio/sample-audio';
import {
  backupFailure,
  maxBackupArchiveBytes,
} from '@/domain/entities/backup/backup';
import type { BackupMediaPort } from '@/domain/entities/backup/backup';
import { recordingMaxBytes } from '@/domain/entities/recording/recording';
import {
  decodeAudioBase64,
  encodeAudioBase64,
} from '@/infrastructure/media/base64';
import nativeMedia from '@/specs/NativeGStudyMedia';
import type { Spec } from '@/specs/NativeGStudyMedia';

function errorCode(error: unknown) {
  if (error && typeof error === 'object' && 'code' in error) {
    if (error.code === 'unavailable') return 'unavailable' as const;
  }
  return 'storage' as const;
}

export function createNativeBackupPort(
  native:
    | Pick<
        Spec,
        | 'readAudio'
        | 'writeAudio'
        | 'remove'
        | 'removeRecording'
        | 'exportBackupFile'
        | 'pickBackupFile'
      >
    | null
    | undefined,
): BackupMediaPort {
  return {
    async readAudio(kind, fileId, byteLength, checksum) {
      if (!native) return backupFailure('unavailable');
      const cap =
        kind === 'reference' ? sampleAudioMaxBytes : recordingMaxBytes;
      try {
        const encoded = await native.readAudio(
          kind,
          fileId,
          byteLength,
          checksum,
        );
        const bytes = decodeAudioBase64(encoded, cap);
        return bytes && bytes.byteLength === byteLength
          ? { kind: 'right', value: bytes }
          : backupFailure('checksumMismatch');
      } catch (error) {
        return backupFailure(errorCode(error));
      }
    },
    async writeAudio(kind, fileId, bytes) {
      if (!native) return backupFailure('unavailable');
      try {
        await native.writeAudio(kind, fileId, encodeAudioBase64(bytes));
        return { kind: 'right', value: undefined };
      } catch (error) {
        return backupFailure(errorCode(error));
      }
    },
    async removeAudio(kind, fileId) {
      if (!native) return backupFailure('unavailable');
      try {
        if (kind === 'reference') await native.remove(fileId);
        else await native.removeRecording(fileId);
        return { kind: 'right', value: undefined };
      } catch (error) {
        return backupFailure(errorCode(error));
      }
    },
    async exportArchive(filename, bytes) {
      if (!native) return backupFailure('unavailable');
      try {
        const exported = await native.exportBackupFile(
          filename,
          encodeAudioBase64(bytes),
        );
        return { kind: 'right', value: exported };
      } catch (error) {
        return backupFailure(errorCode(error));
      }
    },
    async pickArchive() {
      if (!native) return backupFailure('unavailable');
      try {
        const encoded = await native.pickBackupFile();
        if (encoded === null) return { kind: 'right', value: null };
        const bytes = decodeAudioBase64(encoded, maxBackupArchiveBytes);
        return bytes
          ? { kind: 'right', value: bytes }
          : backupFailure('invalidArchive');
      } catch (error) {
        return backupFailure(errorCode(error));
      }
    },
  };
}

export const nativeBackupPort = createNativeBackupPort(nativeMedia);
