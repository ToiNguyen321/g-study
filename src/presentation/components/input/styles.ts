import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, typography, borderWidths }) => ({
    input: {
      // Omit lineHeight on single-line TextInput so iOS centers text vertically instead of pushing it down.
      fontSize: typography.body.fontSize,
      fontWeight: typography.body.fontWeight,
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.control,
      borderRadius: radius.md,
      borderWidth: borderWidths.default,
      color: colors.text.primary,
      minHeight: dimensions.minTouchTarget,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      textAlignVertical: 'center',
    },
    focused: {
      borderColor: colors.border.focus,
      borderWidth: borderWidths.focus,
    },
    multiline: {
      lineHeight: typography.body.lineHeight,
      minHeight: dimensions.multilineInputHeight,
      textAlignVertical: 'top',
    },
    error: { borderColor: colors.status.error },
    disabled: {
      color: colors.text.disabled,
      backgroundColor: colors.bg.disabled,
      borderColor: colors.border.default,
    },
  }),
);
