import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, borderWidths }) => ({
    container: { gap: spacing.lg },
    intro: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    toolbar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    options: { flexDirection: 'row', width: '100%', gap: spacing.sm },
    option: {
      flex: 1,
      minWidth: 0,
      minHeight: dimensions.minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
    },
    optionContent: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      maxWidth: '100%',
    },
    optionLabel: { flexShrink: 1, minWidth: 0 },
    selected: {
      borderColor: colors.action.selected,
      backgroundColor: colors.action.selected,
    },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
  }),
);
