import {
  dictationFailure,
  dictationTextLimit,
} from '@/domain/entities/dictation/dictation';
import type { DictationAttempt } from '@/domain/entities/dictation/dictation';
import type { ReaderLocation } from '@/domain/entities/reader/reader';
import type { DictationRepository } from '@/domain/repositories/dictation-repository';

import { scoreDictation } from './score';

export function createDictation(
  repository: DictationRepository,
  language: string,
) {
  return {
    open: (location: ReaderLocation, repeat = false) =>
      repository.open(location, language, repeat),
    reveal: (attempt: DictationAttempt) =>
      repository.edit(attempt, { reveal: true }),
    saveDraft(attempt: DictationAttempt, answer: string, usedHelp = false) {
      if (answer.length > dictationTextLimit)
        return Promise.resolve(dictationFailure('tooLong'));
      return repository.edit(attempt, {
        answer,
        reveal: usedHelp ? true : undefined,
      });
    },
    submit(attempt: DictationAttempt, answer: string, usedHelp = false) {
      const score = scoreDictation(attempt.referenceText, answer);
      if (score.kind === 'left') return Promise.resolve(score);
      return repository.submit(attempt, answer, score.value, usedHelp);
    },
    readResult: repository.readResult,
    practiceKind: repository.practiceKind,
    history(materialId: string, page = 0) {
      const limit = 12;
      return repository.history(materialId, page * limit, limit);
    },
  };
}
