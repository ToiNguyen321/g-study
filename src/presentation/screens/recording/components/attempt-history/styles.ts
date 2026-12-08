import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ spacing, radius, colors, dimensions, borderWidths }) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.md,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surface,
      minHeight: dimensions.minTouchTarget,
    },
    pressed: { backgroundColor: colors.action.selected },
    disabled: { opacity: 0.5 },
    icon: {
      padding: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.action.selected,
    },
    text: { flex: 1, gap: spacing.xs },
  }),
);
