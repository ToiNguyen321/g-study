import type { DownloadProgress } from '@/domain/services/download-progress';
import nativePronunciation from '@/specs/NativeGStudyPronunciation';

import type { PronunciationRuntime } from '@/domain/services/pronunciation';
import type { PinnedModelPack } from './model-pack';
import publishedPack from './pronunciation-catalog.json';
import releasePolicy from './pronunciation-release-policy.json';
import { createNativeModelPackInstaller } from './native-model-pack';
import { createNativePronunciation } from './native-pronunciation';

/** Published resource preview, anonymously downloaded and SHA-256 verified.
 * Keep quality approval independent from the owner-approved experimental release.
 */
export const pronunciationPackCatalog: readonly PinnedModelPack[] = [
  publishedPack,
];

/** Lazily composes verified install/read/remove with acoustic initialization.
 * Model initialization is an installation smoke check, not corpus equivalence,
 * quality approval or authority to enable the assessment CTA.
 */
export function createPronunciationModels(
  catalog: readonly PinnedModelPack[],
  qualityApproved: boolean,
  qaPreview = false,
) {
  // Explicit experimental access permits scoring; it never marks model quality as approved.
  const assessmentEnabled = qualityApproved || qaPreview;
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
      }).catch(error => {
        // Storage/module setup can fail transiently. A later explicit retry
        // must compose again instead of retaining a rejected promise forever.
        pending = undefined;
        throw error;
      });
    return pending;
  };
  let service:
    | Promise<ReturnType<typeof createNativePronunciation>>
    | undefined;
  const getService = () =>
    (service ??= load()
      .then(installer =>
        createNativePronunciation(
          nativePronunciation ?? null,
          installer,
          assessmentEnabled,
        ),
      )
      .catch(error => {
        service = undefined;
        throw error;
      }));
  const runtime: PronunciationRuntime = {
    available: !!nativePronunciation && !!catalog.length && assessmentEnabled,
    async status() {
      return (await getService()).runtime.status();
    },
    async assess(request, signal) {
      return (await getService()).runtime.assess(request, signal);
    },
  };
  return {
    nativeAvailable: !!nativePronunciation,
    qaPreview: qaPreview && !qualityApproved,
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
      onProgress?: (progress: DownloadProgress) => void,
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
        onProgress,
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
  // Owner approved an experimental production channel on 2026-12-08.
  // Keep qualityApproved=false; the existing preview flag requires the visible notice.
  __DEV__ ||
    (releasePolicy.channel === 'experimental' && releasePolicy.noticeRequired),
);
