import type { ReactNode } from 'react';
import { Text as NativeText } from 'react-native';
import type { TextProps as NativeTextProps } from 'react-native';

import { translate, useUiLocale } from '@/locales/i18n';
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
  | 'warning'
  | 'error';

type TextAlign = 'left' | 'center' | 'right';

type TextProps = Pick<
  NativeTextProps,
  | 'accessibilityRole'
  | 'accessibilityLiveRegion'
  | 'ellipsizeMode'
  | 'numberOfLines'
  | 'testID'
> & {
  variant?: Typography;
  tone?: Tone;
  align?: TextAlign;
} & (
    | { t18n: TranslationKey; children?: never }
    | { children: ReactNode; t18n?: never }
  );

const alignStyles = {
  left: styles.alignLeft,
  center: styles.alignCenter,
  right: styles.alignRight,
} as const;

/** Renders a translated key or dynamic children, using body and primary tokens by default. */
export function Text({
  variant = 'body',
  tone = 'primary',
  align,
  t18n,
  children,
  ...nativeProps
}: TextProps) {
  const locale = useUiLocale();
  return (
    <NativeText
      {...nativeProps}
      style={[
        styles[variant],
        styles[tone],
        align ? alignStyles[align] : undefined,
      ]}
    >
      {t18n === undefined ? children : translate(t18n, locale)}
    </NativeText>
  );
}
