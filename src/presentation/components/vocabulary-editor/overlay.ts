import { createElement } from 'react';

import { useOverlays } from '@/presentation/components/overlay-host/hook';

import { VocabularyEditor } from './index';
import { isSuggestedVocabulary } from './hook';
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
            ? isSuggestedVocabulary(mode)
              ? 'learning.saveToVocabulary'
              : 'vocabulary.manual'
            : mode.kind === 'word'
            ? 'vocabulary.edit'
            : mode.original
            ? 'vocabulary.editSense'
            : 'vocabulary.addSense',
        // The editor scrolls only its fields so save/discard stay in the fixed footer.
        scroll: false,
        contentPadding: false,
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
