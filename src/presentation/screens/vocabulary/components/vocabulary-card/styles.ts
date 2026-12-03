import { StyleSheet } from 'react-native-unistyles';

import type { VocabularyStatus } from '@/domain/entities/vocabulary/vocabulary';

export const styles = StyleSheet.create(
  ({ colors, radius, spacing, borderWidths }) => ({
    card: {
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.lg,
      overflow: 'hidden',
    },
    pressable: {
      padding: spacing.lg,
      gap: spacing.xs,
    },
    pressed: {
      backgroundColor: colors.bg.surfaceMuted,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    termWrap: {
      flex: 1,
      minWidth: 0,
    },
    trailing: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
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
  }),
);
