import { createElement } from 'react';

import { useOverlays } from '@/presentation/components/overlay-host/hook';

import type { TranslationEditorInput } from './hook';
import { TranslationEditor } from './index';

export function useTranslationEditorOverlay() {
  const { showModal } = useOverlays();
  return (input: TranslationEditorInput) => {
    let requestClose: (() => void) | undefined;
    return showModal(
      ({ dismiss }) =>
        createElement(TranslationEditor, {
          ...input,
          dismiss,
          registerClose: close => {
            requestClose = close;
          },
        }),
      {
        titleKey: 'translation.editor.title',
        scroll: false,
        contentPadding: false,
        onRequestClose: dismiss => (requestClose ?? dismiss)(),
      },
    );
  };
}
