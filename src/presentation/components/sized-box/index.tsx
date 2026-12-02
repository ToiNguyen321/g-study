import { View } from 'react-native';

import type { AppTheme } from '@/styles/theme';

import { heights, widths } from './styles';

type Size = keyof AppTheme['spacing'];

/** Adds token-sized space to a layout without creating an accessibility stop. */
export function SizedBox({
  width = 'none',
  height = 'none',
  testID,
}: {
  width?: Size;
  height?: Size;
  testID?: string;
}) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no"
      style={[widths[width], heights[height]]}
      testID={testID}
    />
  );
}
