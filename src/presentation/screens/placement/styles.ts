import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ colors, spacing, radius }) => ({
  footer: { gap: spacing.md },
  footerActions: { flexDirection: 'row', gap: spacing.md },
  previous: { flex: 1 },
  next: { flex: 2 },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    flexWrap: 'wrap',
  },
  progressTrack: {
    height: spacing.xs,
    backgroundColor: colors.bg.surfaceMuted,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  progressFill: (percent: number) => ({
    height: '100%',
    width: `${percent}%` as `${number}%`,
    backgroundColor: colors.action.primary,
  }),
  result: {
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: colors.action.selected,
    borderRadius: radius.xl,
  },
  band: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.default,
  },
}));
