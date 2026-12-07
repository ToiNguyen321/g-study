import type { MaterialScope } from '@/domain/entities/material/material';
import { createOfflineTranslation } from '@/domain/use-cases/translation/offline-translation';
import { offlineInference } from '@/infrastructure/offline-ai/inference';
import { nativeTranslationRuntime } from '@/infrastructure/offline-ai/native-translation';

/** No SDK model downloads or inference at composition. Cache lives with the calling flow. */
export function composeOfflineTranslation(scope: MaterialScope) {
  return createOfflineTranslation(
    scope,
    nativeTranslationRuntime,
    offlineInference.publicationGuard,
  );
}

export const offlineTranslationModels = nativeTranslationRuntime;
