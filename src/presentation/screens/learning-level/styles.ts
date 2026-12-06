import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions }) => ({
    content: { gap: spacing.xl },
    intro: { gap: spacing.sm },
    testCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      backgroundColor: colors.bg.surface,
      borderWidth: 1,
      borderColor: colors.border.default,
      padding: spacing.lg,
      borderRadius: radius.lg,
      minHeight: dimensions.minTouchTarget,
    },
    testIcon: {
      width: dimensions.minTouchTarget,
      height: dimensions.minTouchTarget,
      borderRadius: radius.md,
      backgroundColor: colors.action.selected,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: { flex: 1, gap: spacing.xs },
    current: {
      alignSelf: 'flex-start',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
      backgroundColor: colors.bg.surfaceMuted,
    },
    footer: { gap: spacing.xs },
    pressed: { borderColor: colors.action.primary },
  }),
);
