import type {
  VocabularyStatus,
  VocabularyType,
} from '@/domain/entities/vocabulary/vocabulary';
import type { VocabularyError } from '@/domain/repositories/vocabulary-repository';
import type { TranslationKey } from '@/locales/i18n';

export const vocabularyStatusLabels = {
  new: 'vocabulary.status.new',
  learning: 'vocabulary.status.learning',
  familiar: 'vocabulary.status.familiar',
  mastered: 'vocabulary.status.mastered',
} satisfies Record<VocabularyStatus, TranslationKey>;

export const vocabularyTypeLabels = {
  word: 'vocabulary.type.word',
  phrase: 'vocabulary.type.phrase',
  idiom: 'vocabulary.type.idiom',
} satisfies Record<VocabularyType, TranslationKey>;

export function vocabularyErrorKey(error: VocabularyError): TranslationKey {
  switch (error.code) {
    case 'storage':
      return 'localApp.storageUnavailable';
    case 'notFound':
      return 'vocabulary.error.missing';
    case 'conflict':
      return 'vocabulary.error.conflict';
    case 'archived':
      return 'vocabulary.error.archived';
    case 'staleSource':
      return 'vocabulary.error.staleSource';
    case 'invalidSelection':
      return 'reader.error.selection';
    case 'termRequired':
      return 'vocabulary.error.termRequired';
    case 'meaningRequired':
      return 'vocabulary.error.meaningRequired';
    case 'invalidValue':
      return 'vocabulary.error.invalid';
    case 'duplicateSense':
      return 'vocabulary.error.duplicateSense';
    case 'duplicateWord':
      return 'vocabulary.duplicate';
  }
}
