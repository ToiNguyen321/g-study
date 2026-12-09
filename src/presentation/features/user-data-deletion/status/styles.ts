import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, borderWidths }) => ({
    content: {
      flex: 1,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.xl,
      paddingBottom: spacing.lg,
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    center: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingVertical: spacing.xxxl,
    },
    summary: { alignItems: 'center', gap: spacing.lg },
    hero: {
      width: spacing.xxxl * 2,
      height: spacing.xxxl * 2,
      borderRadius: radius.xl,
      backgroundColor: colors.action.selected,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    warningHero: { backgroundColor: colors.status.warningSoft },
    assurance: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      padding: spacing.lg,
      marginTop: spacing.lg,
      alignSelf: 'stretch',
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.lg,
    },
    assuranceCopy: { flex: 1, gap: spacing.xs },
    footer: {
      gap: spacing.md,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.lg,
      paddingBottom: spacing.lg,
      backgroundColor: colors.bg.screen,
    },
  }),
);
