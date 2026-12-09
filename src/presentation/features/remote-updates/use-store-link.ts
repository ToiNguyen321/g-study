import { useState } from 'react';
import { Linking } from 'react-native';

/** Both optional and mandatory updates open only a Store URL already validated by the manifest parser. */
export function useStoreLink(url: string | null) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return {
    url,
    failed: url !== null && failedUrl === url,
    async open() {
      if (!url) return;
      try {
        await Linking.openURL(url);
        setFailedUrl(null);
      } catch {
        // A delayed failure for an old policy must not mark its replacement as failed.
        setFailedUrl(url);
      }
    },
  };
}
