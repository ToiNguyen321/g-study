import type { ResultState } from '@/core/result-state';
import type {
  AiFailureCode,
  AiResponse,
  AudioPayload,
} from '@/domain/entities/ai/ai';
import type { ReaderLocation } from '@/domain/entities/reader/reader';
import type { RecordingAsset } from '@/domain/entities/recording/recording';
import type { TranslationAssessment } from '@/domain/entities/translation/translation';

export const speakingModes = [
  'listenRepeat',
  'readAloud',
  'shadowing',
] as const;
export type SpeakingMode = (typeof speakingModes)[number];
export type SpeakingAttempt = ReaderLocation & {
  id: string;
  referenceText: string;
  locale: string;
  mode: SpeakingMode;
  asset: RecordingAsset;
  createdAt: string;
};
export type SpeakingSnapshot = {
  attempt: SpeakingAttempt;
  assessments: TranslationAssessment[];
};
export type SpeakingError =
  | {
      code:
        | 'storage'
        | 'stale'
        | 'notFound'
        | 'missing'
        | 'conflict'
        | 'unsupported'
        | 'invalidRecording';
    }
  | { code: 'ai'; reason: AiFailureCode };
export type SpeakingResult<T> = ResultState<T, SpeakingError>;
export function speakingFailure(error: SpeakingError) {
  return { kind: 'left', error } as const;
}

export interface SpeakingRepository {
  submit(
    location: ReaderLocation,
    fileId: string,
    mode: SpeakingMode,
    locale: string,
  ): Promise<SpeakingResult<SpeakingAttempt>>;
  readResult(id: string): Promise<SpeakingResult<SpeakingSnapshot>>;
  history(
    materialId: string,
    offset: number,
    limit: number,
  ): Promise<SpeakingResult<{ items: SpeakingAttempt[]; hasMore: boolean }>>;
  appendAssessment(
    id: string,
    response: AiResponse<'assessSpeaking'>,
  ): Promise<SpeakingResult<TranslationAssessment>>;
}

/** Reads bounded, checksum-verified bytes from the local recording sandbox, only after consent. */
export type ReadSpeakingAudio = (
  asset: RecordingAsset,
) => Promise<SpeakingResult<AudioPayload>>;
