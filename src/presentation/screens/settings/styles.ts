import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, borderWidths, radius, spacing }) => ({
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
    },
    selected: { backgroundColor: colors.action.selected },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
    indicator: {
      alignItems: 'center',
      justifyContent: 'center',
      width: dimensions.smallIconSize,
      height: dimensions.smallIconSize,
      borderRadius: radius.pill,
      borderColor: colors.border.control,
      borderWidth: borderWidths.default,
    },
    selectedIndicator: { borderColor: colors.action.onSelected },
    indicatorDot: {
      width: spacing.sm,
      height: spacing.sm,
      borderRadius: radius.pill,
      backgroundColor: colors.action.onSelected,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
  }),
);
