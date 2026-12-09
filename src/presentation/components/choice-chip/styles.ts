import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions, borderWidths }) => ({
    chip: {
      minHeight: dimensions.minTouchTarget,
      maxWidth: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
      borderWidth: borderWidths.default,
      borderColor: colors.border.control,
      backgroundColor: colors.bg.surface,
    },
    selected: {
      backgroundColor: colors.action.selected,
      borderColor: colors.action.primary,
    },
    label: { flexShrink: 1 },
    disabled: {
      backgroundColor: colors.bg.disabled,
      borderColor: colors.border.default,
    },
    pressed: { borderColor: colors.action.primary },
  }),
);
