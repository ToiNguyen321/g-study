import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, borderWidths }) => ({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
      padding: spacing.lg,
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.lg,
    },
    pressed: {
      backgroundColor: colors.bg.surfaceMuted,
    },
    disabled: {
      backgroundColor: colors.bg.disabled,
      borderColor: colors.border.default,
    },
    iconBadge: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      backgroundColor: colors.action.selected,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconBadgeDisabled: {
      backgroundColor: colors.bg.surfaceMuted,
    },
    body: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
  }),
);
