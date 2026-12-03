import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ spacing, colors, radius, dimensions, borderWidths }) => ({
    header: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    playerSurface: {
      gap: spacing.xs,
      paddingTop: spacing.xs,
    },
    scrubberHitTarget: {
      minHeight: dimensions.minTouchTarget,
      justifyContent: 'center',
    },
    scrubberTrackWrap: {
      position: 'relative',
      height: spacing.md,
      justifyContent: 'center',
    },
    scrubberTrack: {
      height: spacing.xs,
      borderRadius: radius.pill,
      overflow: 'hidden',
      backgroundColor: colors.border.default,
    },
    elapsed: (percent: number) => ({
      height: '100%',
      width: `${percent}%`,
      borderRadius: radius.pill,
      backgroundColor: colors.action.primary,
    }),
    scrubberThumb: (percent: number) => ({
      position: 'absolute',
      left: `${percent}%`,
      marginLeft: -spacing.md / 2,
      width: spacing.md,
      height: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: colors.action.primary,
      borderWidth: borderWidths.focus,
      borderColor: colors.bg.surface,
    }),
    timeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    controlsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xl,
      paddingTop: spacing.sm,
    },
    secondaryControl: (active: boolean, disabled: boolean) => ({
      minWidth: dimensions.minTouchTarget,
      minHeight: dimensions.minTouchTarget,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: disabled
        ? colors.bg.disabled
        : active
        ? colors.action.selected
        : colors.bg.surfaceMuted,
      borderWidth: borderWidths.default,
      borderColor: disabled
        ? colors.border.default
        : active
        ? colors.action.primary
        : 'transparent',
    }),
    secondaryPressed: {
      backgroundColor: colors.border.default,
    },
    playButton: (disabled: boolean) => ({
      width: dimensions.headerHeight,
      height: dimensions.headerHeight,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: disabled ? colors.bg.disabled : colors.action.primary,
    }),
    playButtonPressed: {
      backgroundColor: colors.action.pressed,
    },
  }),
);
