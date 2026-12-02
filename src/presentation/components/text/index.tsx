import type { ReactNode } from 'react';
import { Text as NativeText } from 'react-native';
import type { TextProps as NativeTextProps } from 'react-native';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import type { TypographyVariant } from '@/styles/theme';

import { styles } from './styles';

type Typography = TypographyVariant | 'heading';
type Tone =
  | 'primary'
  | 'secondary'
  | 'disabled'
  | 'onPrimary'
  | 'onSelected'
  | 'action'
  | 'success'
  | 'error';

type TextProps = Pick<
  NativeTextProps,
  'accessibilityRole' | 'accessibilityLiveRegion' | 'testID'
> & {
  variant?: Typography;
  tone?: Tone;
} & (
    | { t18n: TranslationKey; children?: never }
    | { children: ReactNode; t18n?: never }
  );

/** Renders a translated key or dynamic children, using body and primary tokens by default. */
export function Text({
  variant = 'body',
  tone = 'primary',
  t18n,
  children,
  ...nativeProps
}: TextProps) {
  return (
    <NativeText {...nativeProps} style={[styles[variant], styles[tone]]}>
      {t18n === undefined ? children : translate(t18n)}
    </NativeText>
  );
}
