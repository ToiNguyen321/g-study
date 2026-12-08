import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, borderWidths }) => ({
    button: {
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: spacing.sm,
      minHeight: dimensions.minTouchTarget,
      borderRadius: radius.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    iconOnly: {
      minHeight: dimensions.minTouchTarget,
      minWidth: dimensions.minTouchTarget,
      paddingHorizontal: spacing.sm,
    },
    leftAligned: { justifyContent: 'flex-start' },
    // Filled choices have no border; compensate its inset so selecting a row
    // never nudges wrapped sentence text relative to the outlined choices.
    leftBorderless: {
      paddingHorizontal: spacing.lg + borderWidths.default,
      paddingVertical: spacing.sm + borderWidths.default,
    },
    leftLabel: { flex: 1, minWidth: 0 },
    primary: { backgroundColor: colors.action.primary },
    secondary: { backgroundColor: colors.action.selected },
    outline: {
      borderColor: colors.action.primary,
      borderWidth: borderWidths.default,
    },
    ghost: {},
    destructive: {
      borderColor: colors.status.error,
      borderWidth: borderWidths.default,
    },
    inactive: {
      backgroundColor: colors.bg.disabled,
      borderColor: colors.border.default,
    },
    primaryPressed: { backgroundColor: colors.action.pressed },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
  }),
);
