import { StyleSheet } from 'react-native-unistyles';

export const deckStyles = StyleSheet.create(
  ({ colors, spacing, radius, borderWidths, dimensions }) => ({
    content: {
      paddingVertical: spacing.lg,
      gap: spacing.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.md,
      paddingEnd: spacing.xs,
    },
    rowContent: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: dimensions.minTouchTarget,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      gap: spacing.sm,
      borderRadius: radius.md,
    },
    rowText: { flex: 1, gap: spacing.xs },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
    icon: {
      padding: spacing.sm,
      backgroundColor: colors.action.selected,
      borderRadius: radius.md,
    },
    footer: { paddingVertical: spacing.sm },
  }),
);
