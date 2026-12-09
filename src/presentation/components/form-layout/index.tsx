import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';

import { styles } from './styles';

/** A bounded form viewport with a fixed action area outside its scroll content.
 * The parent owns keyboard avoidance and safe areas. Use sheet mode inside Gorhom;
 * the overlay must disable outer scroll/padding and give this layout available height.
 * Content padding stays inside scrolling, so its indicator remains at the viewport edge.
 * Scrolling keeps the keyboard open, avoiding viewport jumps while editing.
 * State, validation, mutation and close guards remain with the caller.
 */
export function FormLayout({
  children,
  footer,
  testID,
  sheet = false,
}: {
  children: ReactNode;
  footer: ReactNode;
  testID: string;
  sheet?: boolean;
}) {
  const Scroller = sheet ? BottomSheetScrollView : ScrollView;
  return (
    <View style={styles.root} testID={testID}>
      <Scroller
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustsScrollIndicatorInsets={false}
        testID={`${testID}.content`}
      >
        {children}
      </Scroller>
      {footer && (
        <View style={styles.footer} testID={`${testID}.footer`}>
          {footer}
        </View>
      )}
    </View>
  );
}
