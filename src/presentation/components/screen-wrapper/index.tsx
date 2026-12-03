import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { ThemedSafeAreaView } from '@/presentation/components/themed-safe-area-view';

import { styles } from './styles';

type SafeAreaEdge = 'top' | 'right' | 'bottom' | 'left';
type ScreenPadding = 'none' | 'sm' | 'md' | 'lg' | 'vertical';

/** Screen layout with safe areas on all edges and adaptive padding by default. Opt into scrolling for static content. */
export function ScreenWrapper({
  children,
  scroll = false,
  keyboardAware = false,
  keyboardVerticalOffset = 0,
  safeAreaEdges = ['top', 'right', 'bottom', 'left'],
  padding,
  contentWidth = 'default',
  testID,
}: {
  children: ReactNode;
  scroll?: boolean;
  keyboardAware?: boolean;
  keyboardVerticalOffset?: number;
  safeAreaEdges?: readonly SafeAreaEdge[];
  padding?: ScreenPadding;
  contentWidth?: 'default' | 'reader' | 'full';
  testID?: string;
}) {
  const widthStyle = {
    default: styles.defaultWidth,
    reader: styles.readerWidth,
    full: undefined,
  }[contentWidth];
  const paddingStyle = styles[padding ?? 'responsivePadding'];
  const content = scroll ? (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={[
        styles.content,
        widthStyle,
        styles.scrollContent,
        paddingStyle,
      ]}
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustsScrollIndicatorInsets={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, widthStyle, styles.fill, paddingStyle]}>
      {children}
    </View>
  );

  return (
    <ThemedSafeAreaView
      edges={safeAreaEdges}
      style={styles.screen}
      testID={testID}
    >
      {keyboardAware && Platform.OS === 'ios' ? (
        <KeyboardAvoidingView
          behavior="padding"
          keyboardVerticalOffset={keyboardVerticalOffset}
          style={styles.fill}
        >
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
    </ThemedSafeAreaView>
  );
}
