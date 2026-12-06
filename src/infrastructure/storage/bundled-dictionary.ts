import { Platform } from 'react-native';

import basic from '@/domain/entities/dictionary/basic-descriptor.json';
import type { BundledDictionarySource } from './dictionary-manager';
import nativeMedia from '@/specs/NativeGStudyMedia';

/** Basic is immutable app content. iOS opens the bundle read-only; Android copies
 * from APK assets into a derived cache only on use. It never touches Full's registry.
 */
export function createBundledDictionarySource(
  platform = Platform.OS,
  loadFileSystem: () => Promise<typeof import('react-native-fs')> = () =>
    import('react-native-fs'),
): BundledDictionarySource {
  return {
    descriptor: {
      ...basic,
      schemaVersion: 1,
      targetLanguage: 'en',
      explanationLanguage: 'vi',
    },
    async path() {
      const fs = await loadFileSystem();
      if (platform === 'ios')
        return `${fs.MainBundlePath}/dictionary/${basic.filename}`;
      if (platform !== 'android' || !nativeMedia)
        throw new Error('Bundled dictionary unavailable.');
      const root = `${fs.CachesDirectoryPath}/gstudy-dictionary-basic`;
      const destination = `${root}/basic-${basic.sha256}.sqlite`;
      const staging = `${root}/basic-stage.sqlite`;
      await fs.mkdir(root);
      if (!(await nativeMedia.isManagedDictionaryPath(root)))
        throw new Error('Invalid Basic cache directory.');
      const valid = async (path: string) =>
        (await nativeMedia!.isManagedDictionaryPath(path)) &&
        Number((await fs.stat(path)).size) === basic.installedBytes &&
        (await fs.hash(path, 'sha256')) === basic.sha256;
      if ((await fs.exists(destination)) && (await valid(destination)))
        return destination;
      try {
        if (await fs.exists(staging)) await fs.unlink(staging);
        await fs.copyFileAssets(`dictionary/${basic.filename}`, staging);
        if (!(await valid(staging)))
          throw new Error('Invalid bundled Basic pack.');
        if (await fs.exists(destination)) await fs.unlink(destination);
        await fs.moveFile(staging, destination);
        return destination;
      } finally {
        if (await fs.exists(staging)) await fs.unlink(staging).catch(() => {});
      }
    },
  };
}
