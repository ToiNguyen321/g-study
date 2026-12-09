import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, borderWidths }) => ({
    summary: { gap: spacing.lg, alignItems: 'center' },
    illustration: {
      width: spacing.xxxl * 2,
      height: spacing.xxxl * 2,
      borderRadius: radius.xl,
      backgroundColor: colors.action.selected,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    badge: {
      borderRadius: radius.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      backgroundColor: colors.action.selected,
    },
    assurance: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surface,
      marginTop: spacing.lg,
      alignSelf: 'stretch',
    },
    assuranceCopy: { flex: 1, gap: spacing.xs },
    error: { alignSelf: 'stretch', paddingTop: spacing.sm },
  }),
);
