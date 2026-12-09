import { useState } from 'react';
import { Linking, Platform } from 'react-native';
import { useAppBuildInfo } from '@/app/app-build-info';
import { configuredStoreUrl } from '@/app/store-links';
import { availableAppUpdate } from '@/domain/remote-updates/notices';
import type { UpdateManifest } from '@/domain/remote-updates/contract';

export function useAppUpdate(manifest: UpdateManifest | null) {
  const release = availableAppUpdate(manifest, Platform.OS, useAppBuildInfo());
  const url = configuredStoreUrl(Platform.OS);
  const [failed, setFailed] = useState(false);
  return {
    release,
    url,
    failed,
    async open() {
      if (!url || !release) return;
      try {
        await Linking.openURL(url);
        setFailed(false);
      } catch {
        setFailed(true);
      }
    },
  };
}
