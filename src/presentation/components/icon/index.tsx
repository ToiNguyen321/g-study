import { Text } from 'react-native';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';

import { styles } from './styles';

const glyphs = { add: '+', back: '‹', close: '×', warning: '!' } as const;
export type IconName = keyof typeof glyphs;

/** Renders a local glyph, decorative by default. Pass `labelKey` for a standalone icon. */
export function Icon({
  name,
  tone = 'primary',
  labelKey,
  testID,
}: {
  name: IconName;
  tone?: 'primary' | 'action' | 'error';
  labelKey?: TranslationKey;
  testID?: string;
}) {
  return (
    <Text
      accessible={labelKey !== undefined}
      accessibilityElementsHidden={labelKey === undefined}
      importantForAccessibility={labelKey === undefined ? 'no' : 'auto'}
      accessibilityRole={labelKey === undefined ? undefined : 'image'}
      accessibilityLabel={
        labelKey === undefined ? undefined : translate(labelKey)
      }
      testID={testID}
      style={[styles.primary, styles[tone]]}
    >
      {glyphs[name]}
    </Text>
  );
}
