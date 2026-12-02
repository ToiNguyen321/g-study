import type { LibraryError } from '@/domain/use-cases/material/library';
import type { TranslationKey } from '@/locales/i18n';

export function libraryErrorKey(error: LibraryError): TranslationKey {
  switch (error.code) {
    case 'validation':
      return `library.editor.${error.reason}`;
    case 'notFound':
      return 'library.notFound';
    case 'conflict':
      return 'library.conflict';
    case 'sourceConfirmationRequired':
      return 'library.editor.confirmSource';
    case 'storage':
      return 'library.storageError';
  }
}
