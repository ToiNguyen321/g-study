import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ colors, radius, spacing }) => ({
  metrics: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  stacked: {
    flexDirection: 'column',
  },
  metric: {
    minWidth: 0,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.bg.surfaceMuted,
  },
  metricColumn: {
    flexGrow: 1,
    flexBasis: 0,
  },
}));
