import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions, borderWidths }) => ({
    select: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      padding: spacing.md,
      minHeight: dimensions.minTouchTarget,
      backgroundColor: colors.bg.surfaceMuted,
      borderRadius: radius.md,
      borderWidth: borderWidths.default,
      borderColor: colors.border.control,
    },
    copy: { flex: 1, gap: spacing.xs },
  }),
);
