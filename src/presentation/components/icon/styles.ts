import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ colors, dimensions }) => ({
  primary: {
    color: colors.text.primary,
    fontSize: dimensions.iconSize,
    lineHeight: dimensions.iconSize,
  },
  action: { color: colors.action.primary },
  error: { color: colors.status.error },
}));
