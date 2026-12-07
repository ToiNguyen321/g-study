import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ borderWidths, colors, dimensions, radius, spacing }) => ({
    trigger: {
      minHeight: dimensions.minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
    },
    count: {
      alignItems: 'center',
      minWidth: spacing.xl,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      backgroundColor: colors.action.selected,
      borderRadius: radius.pill,
    },
    toolbar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
    },
    row: {
      minHeight: dimensions.minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      borderRadius: radius.sm,
    },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
    copy: { flex: 1, minWidth: 0, gap: spacing.xs },
    expandedChevron: { transform: [{ rotate: '90deg' }] },
    check: {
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
