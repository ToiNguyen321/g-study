import { View } from 'react-native';

import { styles } from './styles';

/** Adds a decorative separator. Use `vertical` inside a horizontal layout. */
export function Divider({
  orientation = 'horizontal',
  testID,
}: {
  orientation?: 'horizontal' | 'vertical';
  testID?: string;
}) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no"
      style={styles[orientation]}
      testID={testID}
    />
  );
}
