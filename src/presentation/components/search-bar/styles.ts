import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, typography, borderWidths }) => ({
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: dimensions.minTouchTarget,
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.control,
      borderWidth: borderWidths.default,
      borderRadius: radius.md,
      paddingLeft: spacing.md,
      paddingRight: spacing.xs,
      gap: spacing.sm,
    },
    focused: {
      borderColor: colors.border.focus,
      borderWidth: borderWidths.focus,
    },
    input: {
      // Omit lineHeight on single-line TextInput so iOS centers text vertically instead of pushing it down.
      fontSize: typography.body.fontSize,
      fontWeight: typography.body.fontWeight,
      flex: 1,
      minWidth: 0,
      color: colors.text.primary,
      paddingVertical: spacing.sm,
      textAlignVertical: 'center',
    },
  }),
);
