import { useUpdates } from '@/presentation/features/remote-updates/use-updates';
import { useAppBuildInfo } from '@/app/app-build-info';
/** Checking runs once automatically at cold start; Settings only offers an explicit retry. */
export function useUpdateSettings() {
  const updates = useUpdates(),
    build = useAppBuildInfo();
  return { ...updates, build, refresh: () => updates.checker.refresh(true) };
}
