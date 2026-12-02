import type { BackupError } from '@/domain/entities/backup/backup';
import type { TranslationKey } from '@/locales/i18n';

const labels = {
  storage: 'backup.error.storage',
  invalidArchive: 'backup.error.invalidArchive',
  unsupportedVersion: 'backup.error.unsupportedVersion',
  unsafePath: 'backup.error.unsafePath',
  checksumMismatch: 'backup.error.checksumMismatch',
  invalidData: 'backup.error.invalidData',
  incompleteExport: 'backup.error.incompleteExport',
  cancelled: 'backup.error.cancelled',
  unavailable: 'backup.error.unavailable',
} satisfies Record<BackupError['code'], TranslationKey>;

export function backupErrorKey(error: BackupError): TranslationKey {
  return labels[error.code];
}
