import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing }) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
      padding: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.bg.surfaceMuted,
    },
    pressed: {
      backgroundColor: colors.action.selected,
    },
    badge: {
      alignItems: 'center',
      justifyContent: 'center',
      width: spacing.xxl,
      height: spacing.xxl,
      borderRadius: radius.sm,
      backgroundColor: colors.action.selected,
    },
    text: {
      flex: 1,
      minWidth: 0,
      gap: spacing.xs,
    },
  }),
);
