import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { ThemedSafeAreaView } from '@/presentation/components/themed-safe-area-view';

import { OverlayChrome } from './chrome';
import { renderContent, requestDialogClose } from './hook';
import type { DialogEntry } from './hook';
import { styles } from './styles';

export function Dialog({
  entry,
}: {
  entry: Exclude<DialogEntry, { kind: 'sheet' }>;
}) {
  const { content, handle, options, kind } = entry;
  const popup = kind === 'popup';
  const height = popup ? options.height : undefined;
  const bodyStyle = popup && height === undefined ? styles.scroll : styles.root;
  const contentNode = renderContent(content, handle);

  return (
    <ThemedSafeAreaView
      style={[styles.safeArea, popup ? styles.scrim : styles.panel]}
    >
      <KeyboardAvoidingView
        // Android edge-to-edge Modal windows can keep their full layout height
        // despite adjustResize. Shrink this viewport so form fields can scroll
        // and fixed save/discard footers remain above the IME.
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={popup ? styles.center : styles.root}
      >
        {popup && (entry.options.dismissOnBackdrop ?? true) && (
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            style={styles.backdrop}
            onPress={handle.dismiss}
            testID="app.popup.backdrop"
          />
        )}
        <View
          accessibilityViewIsModal
          style={[
            styles.panel,
            popup ? styles.popup : styles.fullscreen,
            height !== undefined && { height },
          ]}
          testID={`app.${kind}.surface`}
        >
          <OverlayChrome
            titleKey={options.titleKey}
            dismiss={() => requestDialogClose(entry)}
            testID={`app.${kind}.dismiss`}
          />
          {options.scroll ? (
            <ScrollView
              style={bodyStyle}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              contentInsetAdjustmentBehavior="never"
              automaticallyAdjustsScrollIndicatorInsets={false}
            >
              {contentNode}
            </ScrollView>
          ) : (
            <View
              style={[
                options.contentPadding !== false && styles.content,
                bodyStyle,
              ]}
            >
              {contentNode}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </ThemedSafeAreaView>
  );
}
