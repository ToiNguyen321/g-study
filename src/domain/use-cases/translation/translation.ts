import type { ReaderLocation } from '@/domain/entities/reader/reader';
import type {
  LanguagePair,
  TranslationAttempt,
  TranslationDirection,
} from '@/domain/entities/translation/translation';
import { translationTextLimit } from '@/domain/entities/translation/translation';
import type {
  TranslationDraft,
  TranslationError,
  TranslationRepository,
} from '@/domain/repositories/translation-repository';
import type { AiServiceLoader } from '@/domain/use-cases/ai/ai';

function fail(error: TranslationError) {
  return { kind: 'left', error } as const;
}

export function createTranslation(
  repository: TranslationRepository,
  pair: LanguagePair,
  loadAi: AiServiceLoader,
) {
  return {
    list: (location: Omit<ReaderLocation, 'segmentId'>) =>
      repository.list(location, pair),
    save(input: TranslationDraft) {
      const text = input.text.trim();
      if (!text) return Promise.resolve(fail({ code: 'required' }));
      if (text.length > translationTextLimit)
        return Promise.resolve(fail({ code: 'tooLong' }));
      return repository.save({ ...input, ...pair, text });
    },
    open(
      location: ReaderLocation,
      direction: TranslationDirection,
      repeat = false,
    ) {
      return repository.open(location, pair, direction, repeat);
    },
    writeAttempt(attempt: TranslationAttempt, text: string, submit: boolean) {
      const answer = submit ? text.trim() : text;
      if (submit && !answer) return Promise.resolve(fail({ code: 'required' }));
      if (answer.length > translationTextLimit)
        return Promise.resolve(fail({ code: 'tooLong' }));
      return repository.writeAttempt(attempt, answer, submit);
    },
    history(materialId: string, page = 0) {
      const pageSize = 12;
      return repository.history(materialId, page * pageSize, pageSize);
    },
    readResult: repository.readResult,
    async grade(
      attemptId: string,
      options: { signal: AbortSignal; discloseExternalProcessing: boolean },
    ) {
      const { signal, discloseExternalProcessing } = options;
      if (!discloseExternalProcessing) {
        return fail({ code: 'ai', reason: 'consentRequired' });
      }
      const snapshot = await repository.readResult(attemptId);
      if (snapshot.kind === 'left') return snapshot;
      if (signal.aborted) return fail({ code: 'ai', reason: 'cancelled' });
      const service = await loadAi();
      if (!service) return fail({ code: 'ai', reason: 'notConfigured' });
      const { userAnswer, referenceText, sourceLanguage, targetLanguage } =
        snapshot.value.attempt;
      const result = await service.generate(
        {
          task: 'assessTranslation',
          attemptId,
          input: { userAnswer, referenceText, sourceLanguage, targetLanguage },
        },
        { signal, consent: { discloseExternalProcessing } },
      );
      if (signal.aborted) return fail({ code: 'ai', reason: 'cancelled' });
      if (result.kind === 'left')
        return fail({ code: 'ai', reason: result.error.code });
      return repository.appendAssessment(attemptId, result.value);
    },
  };
}
