import { Platform } from 'react-native';
import { useAppBuildInfo } from '@/app/app-build-info';
import { availableAppUpdate } from '@/domain/remote-updates/notices';
import type { UpdateManifest } from '@/domain/remote-updates/contract';
import { useStoreLink } from '../use-store-link';

export function useAppUpdate(manifest: UpdateManifest | null) {
  const release = availableAppUpdate(manifest, Platform.OS, useAppBuildInfo());
  return {
    release,
    ...useStoreLink(release?.storeUrl ?? null),
  };
}
