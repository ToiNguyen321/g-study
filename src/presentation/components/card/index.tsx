import type { ReactNode } from 'react';
import { View } from 'react-native';

import { styles } from './styles';

/** Groups related content on a themed surface with padding and a border. */
export function Card({
  children,
  testID,
}: {
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View style={styles.card} testID={testID}>
      {children}
    </View>
  );
}
