import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions, borderWidths }) => ({
    week: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: spacing.xs,
    },
    day: {
      flex: 1,
      minHeight: 32,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.sm,
      borderColor: 'transparent',
      borderWidth: borderWidths.default,
    },
    dayActive: { backgroundColor: colors.action.selected },
    dayToday: { borderColor: colors.action.primary },
    dot: {
      width: 4,
      height: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.action.primary,
    },
    goalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: dimensions.minTouchTarget,
    },
    goalIcon: {
      padding: spacing.sm,
      backgroundColor: colors.action.selected,
      borderRadius: radius.md,
    },
    goalTitle: { flex: 1, minWidth: 0 },
    goalNotice: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },

    track: {
      height: 8,
      backgroundColor: colors.bg.surface,
      borderWidth: 1,
      borderColor: colors.border.default,
      overflow: 'hidden',
      borderRadius: 4,
    },
    fill: { height: 8, backgroundColor: colors.action.primary },
  }),
);
