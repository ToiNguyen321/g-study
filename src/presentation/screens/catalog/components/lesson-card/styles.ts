import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, radius, spacing, borderWidths, dimensions }) => ({
    card: {
      minHeight: dimensions.minTouchTarget,
      backgroundColor: colors.bg.surface,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      borderRadius: radius.lg,
      padding: spacing.lg,
      gap: spacing.md,
    },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
    metadata: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    level: {
      backgroundColor: colors.action.selected,
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
    },
    topic: { flex: 1, minWidth: 0 },
    footer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      borderTopWidth: borderWidths.default,
      borderTopColor: colors.border.default,
      paddingTop: spacing.md,
    },
    status: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      flexShrink: 1,
    },
  }),
);
