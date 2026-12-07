import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, borderWidths, radius, spacing }) => ({
    divider: {
      height: borderWidths.default,
      backgroundColor: colors.border.default,
    },
    appearanceOptions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    appearanceStack: { flexDirection: 'column', flexWrap: 'nowrap' },
    option: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      justifyContent: 'center',
      alignItems: 'center',
      gap: spacing.sm,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surfaceMuted,
      minHeight: dimensions.minTouchTarget,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.lg,
      borderRadius: radius.md,
    },
    stackedOption: {
      flexBasis: 'auto',
      flexGrow: 0,
      alignSelf: 'stretch',
      flexDirection: 'row',
      paddingVertical: spacing.md,
    },
    selected: {
      backgroundColor: colors.action.selected,
      borderColor: colors.action.primary,
    },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
    checkmark: {
      position: 'absolute',
      top: spacing.xs,
      right: spacing.xs,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
  }),
);
