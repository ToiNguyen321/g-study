import { localApp } from '@/di/local-app';
import { nativeBackupPort } from '@/infrastructure/media/native-backup';

export function composeBackup() {
  return localApp.backup(nativeBackupPort);
}
