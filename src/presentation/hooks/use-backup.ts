import { useMemo } from 'react';

import { composeBackup } from '@/di/backup';

export function useBackup() {
  return useMemo(() => composeBackup(), []);
}
