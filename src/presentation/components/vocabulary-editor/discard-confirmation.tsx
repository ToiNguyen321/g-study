import { useEffect } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, View } from 'react-native';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { ThemedSafeAreaView } from '@/presentation/components/themed-safe-area-view';
import { styles } from './discard-confirmation-styles';

/** A secondary native modal preserves the mounted editor draft. The single-entry overlay host must not replace the editor with this confirmation. Back/backdrop keep editing; only the explicit destructive action discards. */
export function VocabularyDiscardConfirmation({
  onContinue,
  onDiscard,
}: {
  onContinue: () => void;
  onDiscard: () => void;
}) {
  useEffect(() => {
    Keyboard.dismiss();
  }, []);
  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={onContinue}
    >
      <ThemedSafeAreaView style={styles.scrim}>
        <Pressable
          style={styles.backdrop}
          onPress={onContinue}
          accessible={false}
          importantForAccessibility="no"
          testID="vocabulary.editor.confirm.backdrop"
        />
        <View style={styles.center} pointerEvents="box-none">
          <ScrollView
            style={styles.panel}
            contentContainerStyle={styles.content}
            accessibilityViewIsModal
            keyboardShouldPersistTaps="handled"
            testID="vocabulary.editor.confirm"
          >
            <Block gap="lg">
              <Text
                t18n="vocabulary.confirmDiscard"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              <Text t18n="vocabulary.discardDescription" tone="secondary" />
              <Block gap="sm">
                <Button
                  t18n="common.continueEditing"
                  onPress={onContinue}
                  testID="vocabulary.editor.continue"
                />
                <Button
                  t18n="library.editor.discard"
                  variant="destructive"
                  onPress={onDiscard}
                  testID="vocabulary.editor.discard"
                />
              </Block>
            </Block>
          </ScrollView>
        </View>
      </ThemedSafeAreaView>
    </Modal>
  );
}
