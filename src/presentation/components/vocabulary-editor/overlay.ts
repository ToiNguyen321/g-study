import { createElement } from 'react';

import { useOverlays } from '@/presentation/components/overlay-host/hook';

import { VocabularyEditor } from './index';
import type { VocabularyEditorMode } from './hook';

export function useVocabularyEditorOverlay() {
  const { showModal } = useOverlays();

  return (
    mode: VocabularyEditorMode,
    onSaved: (id: string) => void,
    onDismiss?: () => void,
  ) => {
    let requestClose: (() => void) | undefined;
    return showModal(
      ({ dismiss }) =>
        createElement(VocabularyEditor, {
          mode,
          dismiss: () => {
            dismiss();
            onDismiss?.();
          },
          registerClose: close => {
            requestClose = close;
          },
          onSaved,
        }),
      {
        titleKey:
          mode.kind === 'create'
            ? 'vocabulary.manual'
            : mode.kind === 'word'
            ? 'vocabulary.edit'
            : mode.original
            ? 'vocabulary.editSense'
            : 'vocabulary.addSense',
        scroll: true,
        onRequestClose: dismiss => {
          if (requestClose) {
            requestClose();
          } else {
            dismiss();
            onDismiss?.();
          }
        },
      },
    );
  };
}
