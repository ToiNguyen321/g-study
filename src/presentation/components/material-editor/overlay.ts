import { createElement, useRef } from 'react';

import { useOverlays } from '@/presentation/components/overlay-host/hook';

import { MaterialEditor } from './index';
import type { MaterialEditorProps } from './hook';

export function useMaterialEditorOverlay() {
  const { showModal } = useOverlays();
  const closeRequest = useRef<(() => void) | null>(null);

  return (props: Omit<MaterialEditorProps, 'dismiss' | 'closeRequest'>) =>
    showModal(
      ({ dismiss }) =>
        createElement(MaterialEditor, { ...props, dismiss, closeRequest }),
      {
        titleKey:
          props.original === null
            ? 'library.editor.addTitle'
            : 'library.editor.editTitle',
        scroll: false,
        contentPadding: false,
        onRequestClose: dismiss => {
          if (closeRequest.current === null) {
            dismiss();
          } else {
            closeRequest.current();
          }
        },
      },
    );
}
