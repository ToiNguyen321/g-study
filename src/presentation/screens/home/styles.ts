import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, borderWidths }) => ({
    metrics: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.md,
    },
    metricCard: {
      flexGrow: 1,
      flexBasis: 140,
    },
    metricTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
    },
    iconBadge: {
      width: 32,
      height: 32,
      borderRadius: radius.pill,
      backgroundColor: colors.action.selected,
      alignItems: 'center',
      justifyContent: 'center',
    },
    progressTrack: {
      height: spacing.sm,
      borderRadius: radius.pill,
      backgroundColor: colors.bg.surfaceMuted,
      overflow: 'hidden',
    },
    progressFill: (percent: number) => ({
      height: '100%',
      width: `${percent}%`,
      backgroundColor: colors.action.primary,
    }),
    actionsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    quickActionCell: {
      flexGrow: 1,
      flexBasis: '47%',
    },
    recentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
      padding: spacing.md,
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.lg,
    },
    recentMeta: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
  }),
);
