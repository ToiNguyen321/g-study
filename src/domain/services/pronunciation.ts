import type { SpeakingAttempt } from '@/domain/entities/speaking/speaking';
import type { TranslationAssessment } from '@/domain/entities/translation/translation';
import type {
  PronunciationDetails,
  PronunciationResult,
} from '@/domain/entities/pronunciation/pronunciation';

export type PronunciationAssessment = TranslationAssessment & {
  pronunciationDetails: PronunciationDetails;
  jobId: string;
};
export type PronunciationStatus = {
  supported: boolean;
  resource: 'missing' | 'ready' | 'corrupt' | 'preparing';
  /** These versions identify the pinned implementation/pack, never an inferred filename. */
  engineVersion: string | null;
  artifactVersion: string | null;
  scoringVersion: string | null;
};
export type PronunciationRequest = {
  ownerId: string;
  languageProfileId: string;
  jobId: string;
  attempt: SpeakingAttempt;
};

/** Local acoustic boundary. Resolves a recording by verified media ID/checksum;
 * no file path, PCM/base64, logits or network inference crosses this port.
 */
export interface PronunciationRuntime {
  available: boolean;
  status(): Promise<PronunciationResult<PronunciationStatus>>;
  assess(
    request: PronunciationRequest,
    signal: AbortSignal,
  ): Promise<PronunciationResult<unknown>>;
}

/** F06 attempt remains immutable. Appends one Assessment per job under the
 * same owner/profile transaction; guard is checked inside that transaction.
 */
export interface PronunciationRepository {
  readSubmitted(id: string): Promise<PronunciationResult<SpeakingAttempt>>;
  list(id: string): Promise<PronunciationResult<PronunciationAssessment[]>>;
  append(
    input: {
      attempt: SpeakingAttempt;
      jobId: string;
      details: PronunciationDetails;
      summary: string;
    },
    canCommit: () => boolean,
  ): Promise<PronunciationResult<PronunciationAssessment>>;
}
