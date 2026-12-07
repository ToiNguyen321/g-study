import type { MaterialScope } from '@/domain/entities/material/material';
import { pronunciationModels } from '@/infrastructure/offline-ai/pronunciation-models';

import { localApp } from './local-app';
import { approvedPronunciationGuidance } from '@/domain/entities/pronunciation/guidance';
import { pronunciationGuidance } from '@/data/repositories/speaking/pronunciation-guidance';

export const pronunciationResources = pronunciationModels;
export const pronunciationGuidanceFor = (ipa: string) =>
  approvedPronunciationGuidance(pronunciationGuidance, ipa);

/** One scoped facade per consumer; engine activation remains a native QA decision. */
export function composePronunciation(scope: MaterialScope) {
  return {
    ...localApp.pronunciation(scope, pronunciationModels.runtime),
    createJobId: pronunciationModels.createJobId,
  };
}
