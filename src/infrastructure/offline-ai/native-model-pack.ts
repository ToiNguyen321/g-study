import nativeMedia from '@/specs/NativeGStudyMedia';

import { offlineInference } from './inference';
import { createModelPackInstaller, offlineModelDownloads } from './model-pack';
import type { ModelPackStorage, PinnedModelPack } from './model-pack';
import {
  createModelPackStorage,
  modelPackMetadata,
} from './model-pack-storage';

const reservedBytes = 128 * 1024 * 1024;
const metadataFilename = 'pack-info.json';
const maximumMetadataBytes = 64 * 1024;

type Runtime = {
  smokeTest(
    pack: PinnedModelPack,
    privateStagePath: string,
    signal: AbortSignal,
  ): Promise<void>;
  inUse(generation: string): boolean;
};

/**
 * Constructs an app-managed installer for an approved, bundled catalog. Native owns
 * creation, streaming, promotion and the active pointer. The SDK owner validates the
 * staged model and reports live leases before orphan cleanup.
 */
export async function createNativeModelPackInstaller(
  catalog: readonly PinnedModelPack[],
  runtime: Runtime,
  headroomBytes = reservedBytes,
  loadFileSystem: () => Promise<typeof import('react-native-fs')> = () =>
    import('react-native-fs'),
) {
  const native = nativeMedia;
  if (
    !native ||
    typeof native.offlineModelRoot !== 'function' ||
    !catalog.length
  ) {
    return null;
  }
  const root = await native.offlineModelRoot();
  const fs = await loadFileSystem();
  const path = (entry: string) => `${root}/${entry}`;

  const download: ModelPackStorage['download'] = async input => {
    const { signal } = input;
    if (signal.aborted) throw new Error('Model download canceled.');
    const cancel = () => {
      native.cancelOfflineModelDownload().catch(() => {});
    };
    signal.addEventListener('abort', cancel, { once: true });
    // Sample the file the native streaming writer owns; never estimate from elapsed time.
    let open = true;
    let sampling = false;
    const sample = async () => {
      if (!open || signal.aborted || sampling || !input.onProgress) return;
      sampling = true;
      try {
        const info = await fs.stat(`${path(input.stage)}/${input.file}`);
        const bytes = Number(info.size);
        if (
          open &&
          !signal.aborted &&
          info.isFile() &&
          Number.isSafeInteger(bytes) &&
          bytes >= 0 &&
          bytes <= input.maxBytes
        )
          input.onProgress(bytes);
      } catch {
        // Before the response arrives, the native writer has not created its target yet.
      } finally {
        sampling = false;
      }
    };
    const timer = input.onProgress
      ? setInterval(() => {
          sample().catch(() => {});
        }, 400)
      : undefined;
    try {
      const downloadTask = native.downloadOfflineModelFile(
        input.url,
        input.stage,
        input.file,
        input.redirectHosts,
        input.maxBytes,
        input.wifiOnly,
      );
      if (signal.aborted) cancel();
      await downloadTask;
    } finally {
      open = false;
      clearInterval(timer);
      signal.removeEventListener('abort', cancel);
    }
  };

  const storage = createModelPackStorage(
    {
      async freeBytes() {
        return (await fs.getFSInfo()).freeSpace;
      },
      createStage: id => native.createOfflineModelStage(id),
      async listNames() {
        return (await fs.readDir(root)).map(entry => entry.name);
      },
      removeDirectory: entry => native.removeOfflineModelDirectory(entry),
      readActive: id => native.readOfflineModelGeneration(id),
      writeMetadata: (stage, content) => {
        if (content.length > maximumMetadataBytes)
          throw new Error('Model metadata exceeds bounds.');
        return fs.writeFile(
          `${path(stage)}/${metadataFilename}`,
          content,
          'utf8',
        );
      },
      renameDirectory: (stage, target) =>
        native.promoteOfflineModelDirectory(stage, target),
      replaceActive: (id, generation) =>
        native.commitOfflineModelGeneration(id, generation),
      async measure(stage, file) {
        const filename = `${path(stage)}/${file}`;
        const info = await fs.stat(filename);
        if (!info.isFile()) throw new Error('Invalid staged model file.');
        return {
          bytes: Number(info.size),
          sha256: await fs.hash(filename, 'sha256'),
        };
      },
    },
    {
      download,
      async smokeTest(pack, stage, signal) {
        const result = await offlineInference.run(
          active => runtime.smokeTest(pack, path(stage), active),
          signal,
        );
        if (result.kind !== 'completed')
          throw new Error('Model validation interrupted.');
      },
      inUse: generation => runtime.inUse(generation),
    },
  );
  return {
    install: createModelPackInstaller(catalog, storage, headroomBytes),
    /** Verify local bytes without opening an inference runtime or repairing via the network. */
    async read(id: string) {
      if (!catalog.some(pack => pack.id === id))
        return { kind: 'unsupported' } as const;
      try {
        const generation = await native.readOfflineModelGeneration(id);
        if (!generation) return { kind: 'missing' } as const;
        const rootPath = path(generation);
        const manifestPath = `${rootPath}/${metadataFilename}`;
        const info = await fs.stat(manifestPath);
        if (!info.isFile() || Number(info.size) > maximumMetadataBytes) {
          return { kind: 'corrupt' } as const;
        }
        const metadata = await fs.readFile(manifestPath, 'utf8');
        const pack = catalog.find(
          entry => entry.id === id && modelPackMetadata(entry) === metadata,
        );
        if (!pack) return { kind: 'unsupported' } as const;
        let bytes = Number(info.size);
        for (const file of pack.files) {
          const filename = `${rootPath}/${file.name}`;
          const stat = await fs.stat(filename);
          if (
            !stat.isFile() ||
            Number(stat.size) !== file.bytes ||
            (await fs.hash(filename, 'sha256')) !== file.sha256
          )
            return { kind: 'corrupt' } as const;
          bytes += file.bytes;
        }
        // Verification yields to native I/O. Do not return a path removed/replaced meanwhile.
        if ((await native.readOfflineModelGeneration(id)) !== generation)
          return { kind: 'missing' } as const;
        return {
          kind: 'ready',
          generation,
          rootPath,
          version: pack.version,
          bytes,
        } as const;
      } catch {
        return { kind: 'corrupt' } as const;
      }
    },
    async remove(id: string) {
      if (!catalog.some(pack => pack.id === id)) return 'unsupported' as const;
      let removed = false;
      try {
        const download = await offlineModelDownloads.run(async () => {
          const inference = await offlineInference.run(async () => {
            const generation = await native.readOfflineModelGeneration(id);
            if (!generation) return 'removed' as const;
            if (runtime.inUse(generation)) return 'busy' as const;
            await native.clearOfflineModelGeneration(id, generation);
            removed = true;
            // The pointer is gone. Recovery can retry reclaiming this unreferenced directory.
            await native
              .removeOfflineModelDirectory(generation)
              .catch(() => {});
            return 'removed' as const;
          });
          return inference.kind === 'completed'
            ? inference.value
            : inference.kind;
        });
        if (removed) return 'removed' as const;
        return download.kind === 'completed' ? download.value : download.kind;
      } catch {
        return removed ? ('removed' as const) : ('error' as const);
      }
    },
  };
}
