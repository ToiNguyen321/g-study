import type { ReactNode } from 'react';
import type { KeyboardAvoidingViewProps } from 'react-native';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { ThemedSafeAreaView } from '@/presentation/components/themed-safe-area-view';

import { styles } from './styles';

type SafeAreaEdge = 'top' | 'right' | 'bottom' | 'left';
type ScreenPadding = 'none' | 'sm' | 'md' | 'lg' | 'vertical';

/** Screen layout with safe areas, optional scrolling and a fixed footer.
 * Footer stays outside scrolling and inside keyboard avoidance/safe area; callers
 * retain action state. Screens without footer keep their existing layout.
 */
export function ScreenWrapper({
  children,
  scroll = false,
  keyboardAware = false,
  keyboardVerticalOffset = 0,
  keyboardAvoidingBehavior = Platform.OS === 'ios' ? 'padding' : undefined,
  safeAreaEdges = ['top', 'right', 'bottom', 'left'],
  padding,
  contentWidth = 'default',
  testID,
  footer,
  onContentInteraction,
}: {
  children: ReactNode;
  scroll?: boolean;
  keyboardAware?: boolean;
  keyboardVerticalOffset?: number;
  /** Override platform avoidance when a window does not resize for the IME. Existing Android callers keep native resizing by default. */
  keyboardAvoidingBehavior?: KeyboardAvoidingViewProps['behavior'];
  safeAreaEdges?: readonly SafeAreaEdge[];
  padding?: ScreenPadding;
  contentWidth?: 'default' | 'reader' | 'full';
  testID?: string;
  footer?: ReactNode;
  /** User interaction in content, excluding fixed header/footer controls. */
  onContentInteraction?: () => void;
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
      onTouchStart={onContentInteraction}
      onScrollBeginDrag={onContentInteraction}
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
    <View
      onTouchStart={onContentInteraction}
      style={[styles.content, widthStyle, styles.fill, paddingStyle]}
    >
      {children}
    </View>
  );

  const layout = footer ? (
    <View style={styles.fill}>
      {content}
      <View
        style={[styles.content, widthStyle, paddingStyle, styles.footer]}
        testID={testID ? `${testID}.footer` : undefined}
      >
        {footer}
      </View>
    </View>
  ) : (
    content
  );

  return (
    <ThemedSafeAreaView
      edges={safeAreaEdges}
      style={styles.screen}
      testID={testID}
    >
      {keyboardAware && keyboardAvoidingBehavior ? (
        <KeyboardAvoidingView
          behavior={keyboardAvoidingBehavior}
          keyboardVerticalOffset={keyboardVerticalOffset}
          style={styles.fill}
        >
          {layout}
        </KeyboardAvoidingView>
      ) : (
        layout
      )}
    </ThemedSafeAreaView>
  );
}
