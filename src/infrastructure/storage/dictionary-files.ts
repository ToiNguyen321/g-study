import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import type {
  DictionaryDescriptor,
  DictionaryInstallerPort,
} from '@/domain/use-cases/dictionary/install';
import type { DictionaryRegistry } from './dictionary-manager';
import { openDictionary } from './open-dictionary';
import nativeMedia from '@/specs/NativeGStudyMedia';

/** Transport validates GitHub redirects and streams at most maxBytes directly to staging. */
export type SecureDictionaryDownload = (
  url: string,
  destination: string,
  maxBytes: number,
  progress: (bytes: number) => void,
  signal: AbortSignal,
) => Promise<void>;

/**
 * Uses immutable pack files and an atomic SQLite pointer, preserving the old pack on failure.
 * @param loadFileSystem Lazy filesystem boundary; native RNFS in the app, isolated IO in tests.
 */
export async function createDictionaryFiles(
  database: SqliteDatabase,
  downloadSecurely: SecureDictionaryDownload,
  loadFileSystem: () => Promise<typeof import('react-native-fs')> = () =>
    import('react-native-fs'),
): Promise<{
  registry: DictionaryRegistry;
  installer: DictionaryInstallerPort;
}> {
  const fs = await loadFileSystem();
  const root = `${fs.DocumentDirectoryPath}/gstudy-dictionary`;
  const staging = `${root}/download-stage.sqlite`;
  const extracted = `${root}/extract-stage.sqlite`;
  const filenamePattern = /^[a-zA-Z0-9_-]+-[a-f0-9]{64}\.sqlite$/;
  await fs.mkdir(root, { NSURLIsExcludedFromBackupKey: true });
  if (!nativeMedia || !(await nativeMedia.isManagedDictionaryPath(root)))
    throw new Error('Invalid dictionary directory.');
  const validPath = async (path: string) => {
    if (
      !path.startsWith(`${root}/`) ||
      !filenamePattern.test(path.slice(root.length + 1))
    )
      return false;
    if (!nativeMedia || !(await nativeMedia.isManagedDictionaryPath(path)))
      return false;
    const info = await fs.stat(path);
    // RNFS uses NOT_SUPPORTED_ON_IOS here; path/symlink trust comes from the native check above.
    return info.isFile();
  };
  const registry: DictionaryRegistry = {
    async read() {
      const {
        rows: [row],
      } = await database.execute(
        'SELECT pack_id, version, filename, sha256 FROM dictionary_registry WHERE singleton = 1',
      );
      if (!row) return null;
      if (
        typeof row.pack_id !== 'string' ||
        typeof row.version !== 'string' ||
        typeof row.filename !== 'string' ||
        typeof row.sha256 !== 'string' ||
        !filenamePattern.test(row.filename)
      )
        throw new Error('Invalid dictionary registry.');
      return {
        id: row.pack_id,
        version: row.version,
        path: `${root}/${row.filename}`,
        sha256: row.sha256,
      };
    },
    isManagedPath: validPath,
    async clear() {
      await database.execute(
        'DELETE FROM dictionary_registry WHERE singleton = 1',
      );
    },
    async removeFile(path) {
      if (!(await validPath(path))) throw new Error('Invalid dictionary path.');
      await fs.unlink(path);
    },
  };
  const installer: DictionaryInstallerPort = {
    async download(descriptor, progress, signal) {
      if (await fs.exists(staging)) await fs.unlink(staging);
      try {
        await downloadSecurely(
          descriptor.url,
          staging,
          descriptor.downloadBytes,
          progress,
          signal,
        );
      } catch (error) {
        if (await fs.exists(staging)) await fs.unlink(staging).catch(() => {});
        throw error;
      }
      if (!nativeMedia || !(await nativeMedia.isManagedDictionaryPath(staging)))
        throw new Error('Invalid staged file.');
      return staging;
    },
    async extract(path, maxBytes, signal) {
      if (path !== staging || !nativeMedia || signal.aborted)
        throw new Error('Dictionary extraction unavailable.');
      if (await fs.exists(extracted)) await fs.unlink(extracted);
      const media = nativeMedia;
      const cancel = () => {
        media.cancelDictionaryDownload().catch(() => {});
      };
      signal.addEventListener('abort', cancel);
      try {
        const task = media.extractDictionaryGzip(path, extracted, maxBytes);
        if (signal.aborted) cancel();
        await task;
        if (signal.aborted || !(await media.isManagedDictionaryPath(extracted)))
          throw new Error('Dictionary extraction canceled or invalid.');
        return extracted;
      } catch (error) {
        if (await fs.exists(extracted))
          await fs.unlink(extracted).catch(() => {});
        throw error;
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    },
    async freeBytes() {
      return (await fs.getFSInfo()).freeSpace;
    },
    async size(path) {
      return Number((await fs.stat(path)).size);
    },
    hash(path) {
      return fs.hash(path, 'sha256');
    },
    async verify(path, descriptor) {
      try {
        const opened = await openDictionary(
          path,
          descriptor.source,
          descriptor.entryCount,
        );
        opened.close();
        return true;
      } catch {
        return false;
      }
    },
    async promote(path, descriptor: DictionaryDescriptor) {
      if (
        !/^[a-zA-Z0-9_-]+$/.test(descriptor.id) ||
        (path !== staging && path !== extracted)
      )
        throw new Error('Invalid staged pack.');
      let destination = `${root}/${descriptor.id}-${descriptor.sha256}.sqlite`;
      const previous = await registry.read();
      if (await fs.exists(destination)) {
        if (!(await validPath(destination)))
          throw new Error('Invalid installed file.');
        if ((await fs.hash(destination, 'sha256')) === descriptor.sha256)
          await fs.unlink(path);
        else {
          // A corrupt live file is never overwritten before the registry commit succeeds.
          destination = `${root}/${descriptor.id}-repair-${Date.now()}-${
            descriptor.sha256
          }.sqlite`;
          if (await fs.exists(destination))
            throw new Error('Repair destination already exists.');
          await fs.moveFile(path, destination);
        }
      } else await fs.moveFile(path, destination);
      await database.execute(
        'INSERT INTO dictionary_registry (singleton, pack_id, version, filename, sha256) VALUES (1, ?, ?, ?, ?) ON CONFLICT(singleton) DO UPDATE SET pack_id = excluded.pack_id, version = excluded.version, filename = excluded.filename, sha256 = excluded.sha256',
        [
          descriptor.id,
          descriptor.version,
          destination.slice(root.length + 1),
          descriptor.sha256,
        ],
      );
      if (
        previous &&
        previous.path !== destination &&
        (await validPath(previous.path).catch(() => false))
      )
        await fs.unlink(previous.path).catch(() => {});
    },
    async discard(path) {
      if ((path === staging || path === extracted) && (await fs.exists(path)))
        await fs.unlink(path);
    },
  };
  // This factory is lazy and serialized by DI. Recover only files owned by this adapter.
  // A rename before process death may leave an unreferenced immutable pack; the old pointer wins.
  let installed: Awaited<ReturnType<DictionaryRegistry['read']>>;
  try {
    installed = await registry.read();
  } catch {
    await registry.clear();
    installed = null;
  }
  if (await fs.exists(staging)) await fs.unlink(staging);
  if (await fs.exists(extracted)) await fs.unlink(extracted);
  const files = await fs.readDir(root);
  for (const file of files) {
    if (
      filenamePattern.test(file.name) &&
      file.path !== installed?.path &&
      (await validPath(file.path).catch(() => false))
    )
      await fs.unlink(file.path);
  }
  return { registry, installer };
}
