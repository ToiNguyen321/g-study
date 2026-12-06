import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions, borderWidths }) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surface,
      minHeight: dimensions.minTouchTarget,
    },
    selected: {
      borderColor: colors.action.primary,
      backgroundColor: colors.action.selected,
    },
    badge: {
      width: dimensions.minTouchTarget,
      minHeight: dimensions.minTouchTarget,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.bg.surfaceMuted,
    },
    selectedBadge: { backgroundColor: colors.bg.surface },
    copy: { flex: 1, gap: spacing.xs },
    circle: {
      width: spacing.xl,
      height: spacing.xl,
      borderWidth: borderWidths.default,
      borderColor: colors.border.control,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    selectedCircle: {
      borderColor: colors.action.primary,
      backgroundColor: colors.action.primary,
    },
    pressed: { borderColor: colors.action.primary },
  }),
);
