import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';

import { styles } from './styles';

/**
 * Compact search input with leading search icon and contextual 48 dp clear button.
 */
export function SearchBar({
  value,
  onChangeText,
  labelKey,
  clearLabelKey = 'library.clearSearch',
  testID,
  clearTestID,
}: {
  value: string;
  onChangeText: (value: string) => void;
  labelKey: TranslationKey;
  clearLabelKey?: TranslationKey;
  testID?: string;
  clearTestID?: string;
}) {
  const [focused, setFocused] = useState(false);
  const { theme } = useUnistyles();

  return (
    <View style={[styles.field, focused && styles.focused]}>
      <Icon name="search" size="sm" tone={focused ? 'action' : 'muted'} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={translate(labelKey)}
        placeholderTextColor={theme.colors.text.muted}
        accessibilityLabel={translate(labelKey)}
        returnKeyType="search"
        clearButtonMode="never"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.input}
        testID={testID}
      />
      {value.length > 0 && (
        <IconButton
          icon="close"
          labelKey={clearLabelKey}
          onPress={() => onChangeText('')}
          testID={clearTestID}
        />
      )}
    </View>
  );
}
