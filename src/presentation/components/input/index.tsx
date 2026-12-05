import { useUnistyles } from 'react-native-unistyles';
import { useState } from 'react';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { TextInput } from 'react-native';
import type { TextInputProps } from 'react-native';

import { translate, useUiLocale } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

type InputProps = Pick<
  TextInputProps,
  | 'keyboardType'
  | 'secureTextEntry'
  | 'autoCapitalize'
  | 'autoCorrect'
  | 'autoComplete'
  | 'textContentType'
  | 'maxLength'
  | 'onFocus'
  | 'onBlur'
  | 'testID'
  | 'multiline'
> & {
  value: string;
  onChangeText: (value: string) => void;
  labelKey: TranslationKey;
  placeholderKey?: TranslationKey;
  errorKey?: TranslationKey;
  disabled?: boolean;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  renderInput?: (props: TextInputProps) => ReactNode;
};

/** Controlled native input with translated labels and visible focus and error states. */
export function Input({
  labelKey,
  placeholderKey,
  errorKey,
  disabled = false,
  inputRef,
  renderInput,
  onChangeText,
  onFocus,
  onBlur,
  ...inputProps
}: InputProps) {
  const [focused, setFocused] = useState(false);
  const { theme } = useUnistyles();
  useUiLocale();

  const field: TextInputProps = {
    ...inputProps,
    accessibilityLabel: translate(labelKey),
    accessibilityHint: errorKey === undefined ? undefined : translate(errorKey),
    accessibilityState: { disabled },
    editable: !disabled,
    onChangeText: disabled ? undefined : onChangeText,
    placeholder:
      placeholderKey === undefined ? undefined : translate(placeholderKey),
    placeholderTextColor: theme.colors.text.secondary,
    onFocus: event => {
      setFocused(true);
      onFocus?.(event);
    },
    onBlur: event => {
      setFocused(false);
      onBlur?.(event);
    },
    style: [
      styles.input,
      inputProps.multiline && styles.multiline,
      focused && styles.focused,
      errorKey !== undefined && styles.error,
      disabled && styles.disabled,
    ],
  };
  return (
    <Block gap="xs">
      <Text t18n={labelKey} variant="label" />
      {renderInput ? (
        renderInput(field)
      ) : (
        <TextInput {...field} ref={inputRef} />
      )}
      {errorKey !== undefined && (
        <Text
          t18n={errorKey}
          tone="error"
          variant="caption"
          accessibilityLiveRegion="polite"
        />
      )}
    </Block>
  );
}
