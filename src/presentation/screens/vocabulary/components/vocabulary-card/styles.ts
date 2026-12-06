import { StyleSheet } from 'react-native-unistyles';
import type { VocabularyStatus } from '@/domain/entities/vocabulary/vocabulary';
export const styles = StyleSheet.create(
  ({ colors, radius, spacing, borderWidths, dimensions, typography }) => ({
    card: {
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.lg,
      overflow: 'hidden',
    },
    pressable: {
      minHeight: dimensions.minTouchTarget,
      padding: spacing.lg,
      gap: spacing.md,
    },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    termWrap: { flex: 1, minWidth: 0 },
    footer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.sm,
    },
    statusBadge: (status: VocabularyStatus) => ({
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      backgroundColor: colors.vocabulary[status].background,
    }),
    statusText: (status: VocabularyStatus) => ({
      ...typography.caption,
      fontWeight: typography.label.fontWeight,
      color: colors.vocabulary[status].foreground,
    }),
  }),
);
