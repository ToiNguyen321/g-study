import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions }) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: dimensions.minTouchTarget,
      paddingVertical: spacing.sm,
      gap: spacing.md,
      borderRadius: radius.md,
    },
    icon: {
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.action.selected,
    },
    content: { flex: 1, gap: spacing.xs },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
  }),
);
