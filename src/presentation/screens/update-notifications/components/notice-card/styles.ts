import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, borderWidths, dimensions }) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      padding: spacing.lg,
      minHeight: dimensions.minTouchTarget,
      borderRadius: radius.lg,
      backgroundColor: colors.bg.surface,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
    },
    unread: { borderColor: colors.action.primary },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
    badge: {
      padding: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.bg.surfaceMuted,
    },
    unreadBadge: { backgroundColor: colors.action.selected },
    copy: { flex: 1, minWidth: 0, gap: spacing.sm },
    meta: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.sm,
    },
    status: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
      backgroundColor: colors.action.selected,
    },
    arrow: { alignSelf: 'center' },
  }),
);
