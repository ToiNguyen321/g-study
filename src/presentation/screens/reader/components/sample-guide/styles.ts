import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, borderWidths }) => ({
    guide: {
      padding: spacing.md,
      gap: spacing.xs,
      backgroundColor: colors.bg.surfaceMuted,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.md,
    },
  }),
);
