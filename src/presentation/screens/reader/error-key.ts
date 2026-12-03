import type { ReaderError } from '@/domain/repositories/reader-repository';
import type { TranslationKey } from '@/locales/i18n';

export function readerErrorKey(error: ReaderError): TranslationKey {
  switch (error.code) {
    case 'notFound':
      return 'reader.error.missing';
    case 'archived':
      return 'reader.error.archived';
    case 'stale':
      return 'reader.error.stale';
    case 'conflict':
      return 'reader.error.conflict';
    case 'invalidSelection':
      return 'reader.error.selection';
    case 'noteRequired':
      return 'reader.error.noteRequired';
    case 'vocabularyArchived':
      return 'reader.error.vocabularyArchived';
    case 'storage':
      return 'localApp.storageUnavailable';
  }
}
