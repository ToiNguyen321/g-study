import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { AppTheme } from '@/styles/theme';

import { styles } from './styles';

type Gap = keyof AppTheme['spacing'];

/** Arranges children vertically using a semantic gap. The default gap is `none`. */
export function Block({
  children,
  gap = 'none',
  testID,
}: {
  children: ReactNode;
  gap?: Gap;
  testID?: string;
}) {
  return (
    <View style={styles[gap]} testID={testID}>
      {children}
    </View>
  );
}
