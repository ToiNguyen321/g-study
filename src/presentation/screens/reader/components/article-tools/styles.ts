import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ spacing, colors, radius, borderWidths, dimensions }) => ({
    root: { gap: spacing.lg },
    modeSection: { gap: spacing.sm },
    modes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    mode: (selected: boolean) => ({
      flexBasis: '45%',
      flexGrow: 1,
      minHeight: dimensions.minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      padding: spacing.sm,
      borderRadius: radius.md,
      borderWidth: borderWidths.default,
      borderColor: selected ? colors.action.primary : colors.border.default,
      backgroundColor: selected ? colors.action.selected : colors.bg.surface,
    }),
    label: { flex: 1, minWidth: 0 },
    check: { width: spacing.lg },
    actions: {
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      borderRadius: radius.md,
      overflow: 'hidden',
    },
    action: {
      minHeight: dimensions.minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
    },
    divider: {
      borderTopWidth: borderWidths.default,
      borderTopColor: colors.border.default,
    },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
  }),
);
