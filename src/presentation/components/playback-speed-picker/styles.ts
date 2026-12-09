import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions, borderWidths }) => ({
    viewport: {
      flexGrow: 0,
      flexShrink: 1,
    },
    root: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xl,
      paddingVertical: spacing.xs,
    },
    sliderColumn: {
      alignItems: 'center',
      gap: spacing.sm,
    },
    sliderHitTarget: {
      minWidth: dimensions.minTouchTarget,
      height: 200,
      alignItems: 'center',
      justifyContent: 'center',
    },
    track: {
      position: 'relative',
      width: spacing.sm,
      height: '100%',
      borderRadius: radius.pill,
      backgroundColor: colors.bg.surfaceMuted,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.xs,
    },
    fill: (percent: number) => ({
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: `${percent}%`,
      backgroundColor: colors.action.primary,
    }),
    tick: (active: boolean) => ({
      width: spacing.xs,
      height: spacing.xs,
      borderRadius: radius.pill,
      backgroundColor: active ? colors.action.onPrimary : colors.border.control,
      zIndex: 1,
    }),
    thumb: (percent: number) => ({
      position: 'absolute',
      bottom: `${percent}%`,
      marginBottom: -spacing.md,
      width: spacing.xl,
      height: spacing.xl,
      borderRadius: radius.pill,
      backgroundColor: colors.action.primary,
      borderWidth: borderWidths.focus,
      borderColor: colors.bg.surface,
    }),
    controlsColumn: {
      flex: 1,
      minWidth: 0,
      alignItems: 'stretch',
      gap: spacing.md,
    },
    stepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
    },
    stepButton: (disabled: boolean) => ({
      minWidth: dimensions.minTouchTarget,
      minHeight: dimensions.minTouchTarget,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: disabled ? colors.bg.disabled : colors.bg.surfaceMuted,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
    }),
    stepPressed: {
      backgroundColor: colors.border.default,
    },
    presetsColumn: {
      gap: spacing.sm,
    },
    presetButton: (selected: boolean) => ({
      minHeight: dimensions.minTouchTarget,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: selected
        ? colors.action.selected
        : colors.bg.surfaceMuted,
      borderWidth: borderWidths.default,
      borderColor: selected ? colors.action.primary : 'transparent',
    }),
  }),
);
