import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions }) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
      borderRadius: radius.sm,
    },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
    badge: {
      padding: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.action.selected,
    },
    copy: { flex: 1, minWidth: 0, gap: spacing.xs },
    action: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.xs,
    },
  }),
);
