import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, borderWidths, dimensions }) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
      padding: spacing.lg,
      borderBottomWidth: borderWidths.default,
      borderColor: colors.border.default,
    },
    icon: {
      backgroundColor: colors.action.selected,
      padding: spacing.md,
      borderRadius: radius.md,
    },
    copy: { flex: 1, minWidth: 0, gap: spacing.xs },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
  }),
);
