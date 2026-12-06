import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions }) => ({
    option: {
      flexDirection: 'row',
      gap: spacing.md,
      alignItems: 'center',
      padding: spacing.lg,
      minHeight: dimensions.minTouchTarget,
      borderWidth: 1,
      borderColor: colors.border.default,
      borderRadius: radius.lg,
      backgroundColor: colors.bg.surface,
    },
    selected: {
      borderColor: colors.action.primary,
      backgroundColor: colors.action.selected,
    },
    marker: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.bg.surfaceMuted,
      width: spacing.xxl,
      minHeight: spacing.xxl,
      borderRadius: radius.sm,
    },
    copy: { flex: 1 },
    feedback: {
      borderRadius: radius.lg,
      padding: spacing.lg,
      backgroundColor: colors.bg.surfaceMuted,
      gap: spacing.sm,
    },
  }),
);
