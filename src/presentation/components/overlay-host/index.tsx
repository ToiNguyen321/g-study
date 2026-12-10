import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Modal } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Dialog } from './dialog';
import {
  OverlayContext,
  OverlayBlockingContext,
  requestDialogClose,
  useOverlayEntries,
} from './hook';
import { Sheet } from './sheet';
import { styles } from './styles';
import { Toast } from './toast';

/** Mounts one active blocking surface and one toast for the whole app. */
export function OverlayProvider({
  children,
  onBlockingChange,
}: {
  children: ReactNode;
  onBlockingChange?: (blocked: boolean) => void;
}) {
  const { actions, dialog, toast } = useOverlayEntries();
  useEffect(() => {
    onBlockingChange?.(dialog !== null);
    return () => onBlockingChange?.(false);
  }, [dialog, onBlockingChange]);
  const toastNode = toast && <Toast key={toast.id} entry={toast} />;

  return (
    <OverlayContext.Provider value={actions}>
      <OverlayBlockingContext.Provider value={dialog !== null}>
        {children}
        {dialog === null ? (
          toastNode
        ) : (
          <Modal
            transparent
            statusBarTranslucent
            navigationBarTranslucent
            animationType={dialog.kind === 'sheet' ? 'none' : 'fade'}
            onRequestClose={() => requestDialogClose(dialog)}
          >
            <GestureHandlerRootView style={styles.root}>
              <SafeAreaProvider>
                {dialog.kind === 'sheet' ? (
                  <Sheet key={dialog.id} entry={dialog} />
                ) : (
                  <Dialog key={dialog.id} entry={dialog} />
                )}
                {toastNode}
              </SafeAreaProvider>
            </GestureHandlerRootView>
          </Modal>
        )}
      </OverlayBlockingContext.Provider>
    </OverlayContext.Provider>
  );
}
