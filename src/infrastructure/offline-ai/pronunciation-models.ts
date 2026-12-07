import nativePronunciation from '@/specs/NativeGStudyPronunciation';

import { createNativeModelPackInstaller } from './native-model-pack';
import type { PinnedModelPack } from './model-pack';
import type { PronunciationRuntime } from '@/domain/services/pronunciation';
import { createNativePronunciation } from './native-pronunciation';

/** No guessed URL or development /tmp path belongs in a production catalog.
 * Add the exact candidate file list and immutable distribution URLs only after
 * artifact rights/hosting approval. Source approval is already recorded separately.
 */
export const pronunciationPackCatalog: readonly PinnedModelPack[] = [];

/** Lazily composes verified install/read/remove with acoustic initialization.
 * Model initialization is an installation smoke check, not corpus equivalence,
 * quality approval or authority to enable the assessment CTA.
 */
export function createPronunciationModels(
  catalog: readonly PinnedModelPack[],
  qualityApproved: boolean,
) {
  let pending: ReturnType<typeof createNativeModelPackInstaller> | undefined;
  const load = () => {
    if (!pending)
      pending = createNativeModelPackInstaller(catalog, {
        async smokeTest(pack, path, signal) {
          if (
            !nativePronunciation ||
            pack.id !== 'pronunciation-en' ||
            signal.aborted
          )
            throw new Error('Pronunciation unavailable');
          const directory = path.slice(path.lastIndexOf('/') + 1);
          if (!/^(stage|model)_pronunciation-en_[a-f0-9]{32}$/.test(directory))
            throw new Error('Invalid pronunciation generation');
          await nativePronunciation.validatePack(directory);
          if (signal.aborted)
            throw new Error('Pronunciation validation cancelled');
        },
        // T24 owns the inference lease during score/remove/installer smoke. A
        // scorer never remains resident after its work item has settled.
        inUse: () => false,
      });
    return pending;
  };
  let service:
    | Promise<ReturnType<typeof createNativePronunciation>>
    | undefined;
  const getService = () =>
    (service ??= load().then(installer =>
      createNativePronunciation(
        nativePronunciation ?? null,
        installer,
        qualityApproved,
      ),
    ));
  const runtime: PronunciationRuntime = {
    available: !!nativePronunciation && !!catalog.length && qualityApproved,
    async status() {
      return (await getService()).runtime.status();
    },
    async assess(request, signal) {
      return (await getService()).runtime.assess(request, signal);
    },
  };
  return {
    nativeAvailable: !!nativePronunciation,
    downloadBytes:
      catalog
        .find(pack => pack.id === 'pronunciation-en')
        ?.files.reduce((total, file) => total + file.bytes, 0) ?? null,
    async status() {
      return (await getService()).resourceStatus();
    },
    runtime,
    async createJobId() {
      return (await getService()).createJobId();
    },
    preparing: !catalog.length,
    service: getService,
    async install(
      signal: AbortSignal,
      allowCellular: boolean,
      onState: (state: 'downloading' | 'verifying' | 'installing') => void,
    ) {
      const installer = await load();
      const pack = catalog.find(entry => entry.id === 'pronunciation-en');
      if (!installer || !pack) return 'unsupported' as const;
      return installer.install(
        {
          id: pack.id,
          version: pack.version,
          confirmedBytes: pack.files.reduce(
            (total, file) => total + file.bytes,
            0,
          ),
          allowCellular,
        },
        onState,
        signal,
      );
    },
    async remove() {
      return (await load())?.remove('pronunciation-en') ?? 'unsupported';
    },
  };
}

export const pronunciationModels = createPronunciationModels(
  pronunciationPackCatalog,
  false,
);
