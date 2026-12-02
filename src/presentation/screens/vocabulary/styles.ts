import { StyleSheet } from 'react-native-unistyles';

import type { VocabularyStatus } from '@/domain/entities/vocabulary/vocabulary';

export const styles = StyleSheet.create(({ colors, radius, spacing }) => ({
  list: { flex: 1 },
  listContent: {
    gap: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  itemMain: {
    flex: 1,
    minWidth: 0,
  },
  statusBadge: (status: VocabularyStatus) => ({
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.vocabulary[status].background,
  }),
  statusText: (status: VocabularyStatus) => ({
    color: colors.vocabulary[status].foreground,
    fontWeight: '600',
  }),
}));
