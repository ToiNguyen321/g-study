import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, borderWidths }) => ({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
      padding: spacing.lg,
      backgroundColor: colors.action.selected,
      borderColor: colors.action.selected,
      borderWidth: borderWidths.default,
      borderRadius: radius.lg,
    },
    pressed: { borderColor: colors.action.primary },
    iconBadge: {
      minWidth: dimensions.minTouchTarget,
      minHeight: dimensions.minTouchTarget,
      borderRadius: radius.md,
      backgroundColor: colors.bg.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { flex: 1, minWidth: 0, gap: spacing.xs },
  }),
);
