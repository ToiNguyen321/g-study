import { useCallback, useEffect, useRef } from 'react';
import type { ComponentRef } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import type { LessonDefinition } from '@/domain/learning/content';
import { translate } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import type { OverlayHandle } from '@/presentation/components/overlay-host/hook';

import { SuggestionSheet } from './suggestion-sheet';
import { styles } from './styles';

/** Opens the current lesson's suggestions without navigating away from the Reader. */
export function ReaderSuggestionsButton({
  materialId,
  lesson,
  disabled,
  getHeaderHeight,
}: {
  materialId: string;
  lesson: Pick<LessonDefinition, 'words' | 'translations'>;
  disabled: boolean;
  getHeaderHeight: () => number | undefined;
}) {
  const { showBottomSheet } = useOverlays();
  const trigger = useRef<ComponentRef<typeof Pressable>>(null);
  const sheet = useRef<OverlayHandle>(null);

  useEffect(() => () => sheet.current?.dismiss(), []);

  const restoreFocus = useCallback(() => {
    requestAnimationFrame(() => {
      if (trigger.current) {
        AccessibilityInfo.sendAccessibilityEvent(trigger.current, 'focus');
      }
    });
  }, []);

  function open() {
    sheet.current = showBottomSheet(
      <SuggestionSheet
        materialId={materialId}
        lesson={lesson}
        restoreFocus={restoreFocus}
      />,
      {
        titleKey: 'learning.suggestedWords',
        screenHeaderHeight: getHeaderHeight(),
        snapPoints: ['100%'],
        scroll: false,
        fillContent: true,
        contentPadding: false,
      },
    );
  }

  return (
    <Pressable
      ref={trigger}
      accessibilityRole="button"
      accessibilityLabel={`${translate('learning.suggestedWords')}, ${
        lesson.words.length
      }`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={open}
      style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      testID="learning.reader.suggestions"
    >
      <Text
        t18n="learning.suggestedWordsShort"
        variant="label"
        tone={disabled ? 'disabled' : 'action'}
      />
      <View style={styles.count}>
        <Text variant="caption" tone="onSelected">
          {lesson.words.length}
        </Text>
      </View>
    </Pressable>
  );
}
