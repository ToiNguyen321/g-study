import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions }) => ({
    container: { gap: spacing.xl },
    hero: { gap: spacing.md, paddingVertical: spacing.lg },
    heroIcon: {
      width: dimensions.headerHeight,
      height: dimensions.headerHeight,
      borderRadius: radius.lg,
      backgroundColor: colors.action.selected,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      backgroundColor: colors.bg.surfaceMuted,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
    },
    steps: { gap: spacing.lg },
    step: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
    number: {
      backgroundColor: colors.bg.surfaceMuted,
      borderRadius: radius.pill,
      width: spacing.xxl,
      minHeight: spacing.xxl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: { flex: 1, gap: spacing.xs },
    warning: {
      backgroundColor: colors.status.warningSoft,
      padding: spacing.lg,
      gap: spacing.sm,
      borderRadius: radius.lg,
    },
    warningTitle: {
      flexDirection: 'row',
      gap: spacing.sm,
      alignItems: 'center',
    },
  }),
);
