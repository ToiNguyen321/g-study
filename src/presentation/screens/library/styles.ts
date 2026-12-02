import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ colors, radius, spacing }) => ({
  list: { flex: 1 },
  listContent: {
    gap: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  tagsPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.bg.surfaceMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  cardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingTop: spacing.xs,
  },
  primaryAction: {
    flexGrow: 1,
  },
}));
