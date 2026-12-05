import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { ViewProps } from 'react-native';
import { ThemedSafeAreaView } from '@/presentation/components/themed-safe-area-view';

import type { TranslationKey } from '@/locales/i18n';
import { IconButton } from '@/presentation/components/icon-button';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/** Shared header with an optional back action, subtitle and trailing content. It applies its own safe areas by default. */
export function Header({
  titleKey,
  title,
  subtitleKey,
  onBack,
  rightAction,
  onContentLayout,
  safeArea = true,
  testID,
}: {
  subtitleKey?: TranslationKey;
  onBack?: () => void;
  rightAction?: ReactNode;
  onContentLayout?: ViewProps['onLayout'];
  safeArea?: boolean;
  testID?: string;
} & (
  | { titleKey: TranslationKey; title?: never }
  | { title: string; titleKey?: never }
)) {
  return (
    <ThemedSafeAreaView
      edges={safeArea ? ['top', 'left', 'right'] : []}
      style={styles.header}
      testID={testID}
    >
      <View style={styles.content} onLayout={onContentLayout}>
        {onBack && (
          <IconButton
            icon="back"
            labelKey="common.back"
            onPress={onBack}
            testID={testID ? `${testID}.back` : undefined}
          />
        )}
        <View style={styles.titles}>
          {titleKey === undefined ? (
            <Text
              accessibilityRole="header"
              variant="headerTitle"
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {title}
            </Text>
          ) : (
            <Text
              accessibilityRole="header"
              t18n={titleKey}
              variant="headerTitle"
              numberOfLines={1}
              ellipsizeMode="tail"
            />
          )}
          {subtitleKey !== undefined && (
            <Text
              t18n={subtitleKey}
              tone="secondary"
              variant="caption"
              numberOfLines={1}
              ellipsizeMode="tail"
            />
          )}
        </View>
        {rightAction}
      </View>
    </ThemedSafeAreaView>
  );
}
