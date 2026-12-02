import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, radius, spacing, borderWidths }) => ({
    card: {
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.md,
      padding: spacing.lg,
    },
  }),
);
