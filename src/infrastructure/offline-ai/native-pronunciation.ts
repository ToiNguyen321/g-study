import engineLock from '@/assets/pronunciation/engine-lock.json';
import type { PronunciationError } from '@/domain/entities/pronunciation/pronunciation';
import { isPronunciationJobId } from '@/domain/entities/pronunciation/pronunciation';
import type { PronunciationStatus } from '@/domain/services/pronunciation';
import nativeMedia from '@/specs/NativeGStudyMedia';
import nativePronunciation from '@/specs/NativeGStudyPronunciation';

import type {
  NativeAcousticWorker,
  VerifiedEnglishResources,
} from './local-pronunciation-driver';
import { createLocalPronunciationDriver } from './local-pronunciation-driver';
import type { createNativeModelPackInstaller } from './native-model-pack';
import {
  AcousticDriverFailure,
  createPronunciationRuntime,
} from './pronunciation-runtime';

const engineVersion = 'pronunciada-' + engineLock.revision;
const artifactVersion = 'pronunciation-en-v1.0.0';
const scoringVersion = 'pronunciada-en-v1-strictness-0.5-frontend-v1';
type Installer = NonNullable<
  Awaited<ReturnType<typeof createNativeModelPackInstaller>>
>;
type Native = NonNullable<typeof nativePronunciation>;
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function failure(error: unknown): AcousticDriverFailure {
  const allowed: PronunciationError['code'][] = [
    'unsupported',
    'modelMissing',
    'invalidResult',
    'cancelled',
    'stale',
    'insufficientAudio',
  ];
  return new AcousticDriverFailure(
    record(error) && allowed.some(code => code === error.code)
      ? allowed.find(code => code === error.code) ?? 'engineError'
      : 'engineError',
  );
}

/** The installer is supplied only after an immutable distribution descriptor and
 * initialization/equivalence checks exist. A prepared local candidate must not
 * masquerade as an installed pack. No filesystem/network work at composition.
 */
export function createNativePronunciation(
  native: Native | null,
  installer: Installer | null,
  qualityApproved = false,
) {
  const resources: VerifiedEnglishResources = {
    async status() {
      const base: PronunciationStatus & { generation: string | null } = {
        supported: false,
        resource: 'preparing',
        engineVersion,
        artifactVersion,
        scoringVersion,
        generation: null,
      };
      if (!native) return base;
      const capability: unknown = JSON.parse(await native.status());
      if (
        !record(capability) ||
        capability.engineVersion !== engineVersion ||
        capability.supported !== true
      )
        return base;
      if (!installer) return { ...base, supported: true };
      const pack = await installer.read('pronunciation-en');
      if (pack.kind !== 'ready')
        return {
          ...base,
          supported: true,
          resource: pack.kind === 'corrupt' ? 'corrupt' : 'missing',
        };
      if (pack.version !== artifactVersion)
        return { ...base, supported: true, resource: 'corrupt' };
      return {
        ...base,
        supported: true,
        resource: 'ready',
        generation: pack.generation,
      };
    },
    async readFrontend(generation) {
      if (!native) throw new AcousticDriverFailure('unsupported');
      const data: unknown = JSON.parse(await native.readFrontend(generation));
      if (
        !record(data) ||
        typeof data.lexicon !== 'string' ||
        typeof data.lts !== 'string' ||
        data.lexicon.length > 8 * 1024 * 1024 ||
        data.lts.length > 1024 * 1024
      )
        throw new AcousticDriverFailure('invalidResult');
      return { lexicon: data.lexicon, lts: data.lts };
    },
    async isCurrent(generation) {
      return (
        !!nativeMedia &&
        (await nativeMedia.readOfflineModelGeneration('pronunciation-en')) ===
          generation
      );
    },
  };
  const worker: NativeAcousticWorker = {
    async scoreVerified(input) {
      if (!native) throw new AcousticDriverFailure('unsupported');
      try {
        const result: unknown = JSON.parse(
          await native.score(JSON.stringify(input)),
        );
        if (
          !record(result) ||
          typeof result.json !== 'string' ||
          result.json.length > 128 * 1024 ||
          typeof result.durationMs !== 'number' ||
          !Number.isSafeInteger(result.durationMs) ||
          result.durationMs <= 0 ||
          result.durationMs > 30000
        )
          throw new AcousticDriverFailure('invalidResult');
        return { json: result.json, durationMs: result.durationMs };
      } catch (error) {
        if (error instanceof AcousticDriverFailure) throw error;
        throw failure(error);
      }
    },
    async close() {
      await native?.close();
    },
  };
  const driver = native
    ? createLocalPronunciationDriver(resources, worker)
    : undefined;
  return {
    resourceStatus: async (): Promise<PronunciationStatus> =>
      resources.status(),
    runtime: createPronunciationRuntime(
      driver,
      qualityApproved && installer !== null,
    ),
    async createJobId() {
      if (!native) throw new AcousticDriverFailure('unsupported');
      const id = await native.createJobId();
      if (!isPronunciationJobId(id))
        throw new AcousticDriverFailure('invalidResult');
      return id;
    },
  };
}
