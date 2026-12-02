import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ colors, borderWidths }) => ({
  horizontal: {
    height: borderWidths.default,
    backgroundColor: colors.border.default,
    alignSelf: 'stretch',
  },
  vertical: {
    width: borderWidths.default,
    backgroundColor: colors.border.default,
    alignSelf: 'stretch',
  },
}));
