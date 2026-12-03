import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, borderWidths }) => ({
    container: {
      flexDirection: 'row',
      backgroundColor: colors.bg.surfaceMuted,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.md,
      padding: spacing.xs,
      gap: spacing.xs,
    },
    segment: {
      flex: 1,
      minHeight: dimensions.minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderRadius: radius.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    selected: {
      backgroundColor: colors.action.selected,
    },
    pressed: {
      backgroundColor: colors.bg.surface,
    },
  }),
);
