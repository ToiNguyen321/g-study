import { useUpdates } from '../use-updates';
import { AppUpdateCard } from '../app-update-card';
export function HomeUpdateBanner() {
  const { manifest } = useUpdates();
  return <AppUpdateCard manifest={manifest} />;
}
