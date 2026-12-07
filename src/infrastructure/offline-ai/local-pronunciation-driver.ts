import type {
  PronunciationRequest,
  PronunciationStatus,
} from '@/domain/services/pronunciation';

import { AcousticDriverFailure } from './pronunciation-runtime';
import type { AcousticDriver } from './pronunciation-runtime';
import { parseEnglishFrontendData } from './english-frontend/data';
import { createEnglishTarget } from './english-frontend/target';

/** Owned by the T24 verified pack installer. Reading must verify exact bytes,
 * checksum and generation, refuse symlinks/extra paths, and perform no download.
 */
export interface VerifiedEnglishResources {
  status(): Promise<PronunciationStatus & { generation: string | null }>;
  readFrontend(generation: string): Promise<{ lexicon: string; lts: string }>;
  isCurrent(generation: string): Promise<boolean>;
}

/** Native-only file resolution and AAC/M4A decoder + C++ boundary. The platform
 * implementation must verify bytes/checksum and actual duration independently of
 * SQLite metadata. Only bounded JSON returns; PCM remains on the native worker.
 */
export interface NativeAcousticWorker {
  scoreVerified(input: {
    generation: string;
    fileId: string;
    checksum: string;
    byteLength: number;
    expectedDurationMs: number;
    targetJson: string;
  }): Promise<{ json: string; durationMs: number }>;
  close(): Promise<void>;
}

/** Binds the local EN frontend to verified resources and native acoustics. No
 * frontend data is read at startup or when reading history. The caller holds the
 * T24 inference lease throughout this operation and the subsequent native close.
 */
export function createLocalPronunciationDriver(
  resources: VerifiedEnglishResources,
  worker: NativeAcousticWorker,
): AcousticDriver {
  return {
    status: () => resources.status(),
    async score(request: PronunciationRequest, signal: AbortSignal) {
      const checkActive = () => {
        if (signal.aborted) throw new AcousticDriverFailure('cancelled');
      };
      checkActive();
      const status = await resources.status();
      checkActive();
      if (!status.supported) throw new AcousticDriverFailure('unsupported');
      if (status.resource === 'preparing')
        throw new AcousticDriverFailure('packPreparing');
      if (
        status.resource !== 'ready' ||
        !status.generation ||
        !status.engineVersion ||
        !status.artifactVersion ||
        !status.scoringVersion
      )
        throw new AcousticDriverFailure('modelMissing');
      const strings = await resources.readFrontend(status.generation);
      checkActive();
      const data = parseEnglishFrontendData(strings.lexicon, strings.lts);
      const target = createEnglishTarget(request.attempt.referenceText, data);
      if (target.kind === 'left')
        throw new AcousticDriverFailure(target.error.code);
      if (!(await resources.isCurrent(status.generation)))
        throw new AcousticDriverFailure('stale');
      checkActive();
      const { asset } = request.attempt;
      const output = await worker.scoreVerified({
        generation: status.generation,
        fileId: asset.fileId,
        checksum: asset.checksum,
        byteLength: asset.byteLength,
        expectedDurationMs: asset.durationMs,
        targetJson: JSON.stringify(target.value),
      });
      if (!(await resources.isCurrent(status.generation)))
        throw new AcousticDriverFailure('stale');
      checkActive();
      return {
        ...output,
        target: target.value,
        engineVersion: status.engineVersion,
        artifactVersion: status.artifactVersion,
        scoringVersion: status.scoringVersion,
      };
    },
    close: () => worker.close(),
  };
}
