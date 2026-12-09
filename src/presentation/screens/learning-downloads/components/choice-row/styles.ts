import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions, borderWidths }) => ({
    row: {
      minHeight: dimensions.minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
    },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
    content: { flex: 1, minWidth: 0, gap: spacing.xs },
    box: {
      width: dimensions.iconSize,
      height: dimensions.iconSize,
      borderRadius: radius.sm,
      borderWidth: borderWidths.default,
      borderColor: colors.border.control,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checked: {
      backgroundColor: colors.action.selected,
      borderColor: colors.action.primary,
    },
  }),
);
