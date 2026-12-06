import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, radius, spacing, borderWidths, dimensions }) => ({
    card: {
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.lg,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    mainPress: {
      flex: 1,
      minWidth: 0,
      padding: spacing.lg,
      paddingRight: spacing.xs,
    },
    mainPressed: {
      backgroundColor: colors.bg.surfaceMuted,
    },
    mainContent: { gap: spacing.lg },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
    },
    titleCopy: { flex: 1, minWidth: 0, gap: spacing.sm },
    bookBadge: {
      minWidth: dimensions.minTouchTarget,
      minHeight: dimensions.minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.action.selected,
      borderRadius: radius.md,
    },
    archivedBadge: { backgroundColor: colors.bg.surfaceMuted },
    tagsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    tagChip: {
      backgroundColor: colors.bg.surfaceMuted,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      maxWidth: '100%',
      flexShrink: 1,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    readCue: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    menuWrap: {
      paddingTop: spacing.xs,
      paddingRight: spacing.xs,
    },
  }),
);
