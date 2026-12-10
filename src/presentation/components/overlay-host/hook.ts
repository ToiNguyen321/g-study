import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import type { TranslationKey } from '@/locales/i18n';

export type OverlayHandle = { dismiss(): void };
export type OverlayContent =
  | ReactElement
  | ((handle: OverlayHandle) => ReactElement | null);

type DialogOptions = {
  titleKey?: TranslationKey;
  scroll?: boolean;
  /** Disable outer padding when content owns its viewport and inner padding. */
  contentPadding?: boolean;
};
type GuardedDialogOptions = DialogOptions & {
  onRequestClose?: (dismiss: () => void) => void;
};
type PopupOptions = DialogOptions & {
  dismissOnBackdrop?: boolean;
  /** Optional fixed fraction of the available space below the screen header. */
  height?: `${number}%`;
};
type SheetOptions = GuardedDialogOptions & {
  /** Wheel/gesture controls own content drags; the sheet handle can still dismiss. */
  enableContentPanningGesture?: boolean;
  /** Fixed-height content owns its scroll viewport and pinned actions. */
  fillContent?: boolean;
  dismissOnBackdrop?: boolean;
  /** Height of the underlying screen header content, excluding safe area and border. */
  screenHeaderHeight?: number;
  snapPoints?: readonly (number | `${number}%`)[];
};
type ToastOptions = {
  tone?: 'info' | 'success' | 'error';
  durationMs?: number | null;
};

type Entry = { id: number; handle: OverlayHandle };
type DialogRequest = { content: OverlayContent } & (
  | { kind: 'modal'; options: GuardedDialogOptions }
  | { kind: 'popup'; options: PopupOptions }
  | { kind: 'sheet'; options: SheetOptions }
);
export type DialogEntry = Entry & DialogRequest;
export type ToastEntry = Entry & {
  content: OverlayContent | TranslationKey;
  options: ToastOptions;
};

type OverlayActions = {
  showBottomSheet(
    content: OverlayContent,
    options?: SheetOptions,
  ): OverlayHandle;
  showModal(
    content: OverlayContent,
    options?: GuardedDialogOptions,
  ): OverlayHandle;
  showPopup(content: OverlayContent, options?: PopupOptions): OverlayHandle;
  showToast(
    content: OverlayContent | TranslationKey,
    options?: ToastOptions,
  ): OverlayHandle;
  dismissToast(): void;
};

/** Blocking overlay state for features that must postpone system permission dialogs. */
export const OverlayBlockingContext = createContext(false);

export const OverlayContext = createContext<OverlayActions | null>(null);

/** Shows content in the app host. Each returned handle dismisses only its own entry. */
export function useOverlays(): OverlayActions {
  const actions = useContext(OverlayContext);
  if (actions === null) {
    throw new Error('OverlayProvider is required.');
  }
  return actions;
}

export function useOverlayEntries() {
  const nextId = useRef(0);
  const [dialog, setDialog] = useState<DialogEntry | null>(null);
  const [toast, setToast] = useState<ToastEntry | null>(null);

  const [actions] = useState<OverlayActions>(() => {
    function showDialog(request: DialogRequest) {
      const id = ++nextId.current;
      const handle = {
        dismiss: () =>
          setDialog(current => (current?.id === id ? null : current)),
      };
      setDialog({ ...request, id, handle });
      return handle;
    }

    return {
      showBottomSheet: (content, options = {}) =>
        showDialog({ kind: 'sheet', content, options }),
      showModal: (content, options = {}) =>
        showDialog({ kind: 'modal', content, options }),
      showPopup: (content, options = {}) =>
        showDialog({
          kind: 'popup',
          content,
          options: { scroll: true, ...options },
        }),
      showToast(content, options = {}) {
        const id = ++nextId.current;
        const handle = {
          dismiss: () =>
            setToast(current => (current?.id === id ? null : current)),
        };
        setToast({ id, handle, content, options });
        return handle;
      },
      dismissToast: () => setToast(null),
    };
  });

  useEffect(() => {
    if (toast === null) {
      return;
    }
    // Errors are transient toasts too. Persistent recovery belongs in the screen,
    // not a notification that waits forever for the user to close it.
    const durationMs = toast.options.durationMs ?? 5000;
    const timer = setTimeout(toast.handle.dismiss, durationMs);
    return () => clearTimeout(timer);
  }, [toast]);

  return { actions, dialog, toast };
}

export function renderContent(content: OverlayContent, handle: OverlayHandle) {
  return typeof content === 'function' ? content(handle) : content;
}

/** Runs the optional modal close guard for chrome and system Back. */
export function requestDialogClose(entry: DialogEntry) {
  if (entry.kind !== 'popup' && entry.options.onRequestClose !== undefined) {
    entry.options.onRequestClose(entry.handle.dismiss);
  } else {
    entry.handle.dismiss();
  }
}
