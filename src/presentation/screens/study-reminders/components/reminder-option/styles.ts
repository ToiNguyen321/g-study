import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, dimensions, radius }) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
    },
    copy: { flex: 1, gap: spacing.xs },
    badge: {
      backgroundColor: colors.action.selected,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    time: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      padding: spacing.md,
      backgroundColor: colors.bg.surfaceMuted,
      borderRadius: radius.md,
      minHeight: dimensions.minTouchTarget,
    },
    inputs: { flexDirection: 'row', gap: spacing.md },
    field: { flex: 1 },
    switchTarget: {
      minHeight: dimensions.minTouchTarget,
      minWidth: dimensions.minTouchTarget,
      justifyContent: 'center',
      alignItems: 'center',
    },
  }),
);
