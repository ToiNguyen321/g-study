import { localApp } from '@/di/local-app';
import { nativeBackupPort } from '@/infrastructure/media/native-backup';
import { offlineInference } from '@/infrastructure/offline-ai/inference';

export function composeBackup() {
  const backup = localApp.backup(nativeBackupPort);
  return {
    ...backup,
    async restorePackage(...args: Parameters<typeof backup.restorePackage>) {
      const resumeUpdates = localApp.suspendRemoteUpdates();
      const resume = offlineInference.suspend();
      try {
        return await backup.restorePackage(...args);
      } finally {
        resumeUpdates();
        resume();
      }
    },
  };
}
