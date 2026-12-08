import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ spacing, radius, dimensions, colors, borderWidths }) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
      padding: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.bg.surface,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
    },
    selected: {
      borderColor: colors.action.primary,
      backgroundColor: colors.action.selected,
    },
    disabled: { opacity: 0.5 },
    description: { flex: 1, gap: spacing.xs },
    score: {
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: dimensions.minTouchTarget,
      minHeight: dimensions.minTouchTarget,
      padding: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.bg.surfaceMuted,
    },
  }),
);
