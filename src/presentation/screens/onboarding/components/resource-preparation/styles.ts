import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions, borderWidths }) => ({
    content: {
      gap: spacing.xl,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.lg,
    },
    heading: { gap: spacing.md },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
      gap: spacing.md,
    },
    hero: {
      width: dimensions.minTouchTarget,
      height: dimensions.minTouchTarget,
      borderRadius: radius.lg,
      backgroundColor: colors.action.selected,
      alignItems: 'center',
      justifyContent: 'center',
    },
    option: {
      minHeight: dimensions.minTouchTarget,
      borderRadius: radius.lg,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surface,
      padding: spacing.lg,
      gap: spacing.md,
    },
    selected: {
      borderColor: colors.action.primary,
      backgroundColor: colors.action.selected,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    text: { flex: 1, gap: spacing.xs },
    check: {
      width: spacing.xl,
      height: spacing.xl,
      borderWidth: borderWidths.default,
      borderColor: colors.border.control,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    readyMark: {
      width: spacing.xl,
      height: spacing.xl,
      borderRadius: radius.pill,
      backgroundColor: colors.status.successSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    footer: {
      gap: spacing.sm,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.lg,
      backgroundColor: colors.bg.screen,
    },
  }),
);
