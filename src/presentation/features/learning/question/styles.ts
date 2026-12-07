import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ borderWidths, colors, spacing, radius, dimensions }) => ({
    option: {
      flexDirection: 'row',
      gap: spacing.md,
      alignItems: 'center',
      padding: spacing.lg,
      minHeight: dimensions.minTouchTarget,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      borderRadius: radius.lg,
      backgroundColor: colors.bg.surface,
    },
    selected: {
      borderColor: colors.action.primary,
      backgroundColor: colors.action.selected,
    },
    radio: {
      width: dimensions.smallIconSize,
      height: dimensions.smallIconSize,
      borderRadius: radius.pill,
      borderWidth: borderWidths.default,
      borderColor: colors.border.control,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioSelected: { borderColor: colors.action.primary },
    radioDot: {
      width: spacing.sm,
      height: spacing.sm,
      borderRadius: radius.pill,
      backgroundColor: colors.action.primary,
    },
    correct: {
      borderColor: colors.status.success,
      backgroundColor: colors.status.successSoft,
    },
    incorrect: {
      borderColor: colors.status.error,
      backgroundColor: colors.status.errorSoft,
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
