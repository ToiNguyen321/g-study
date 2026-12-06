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
    headerTitle: {
      flex: 1,
      minWidth: 0,
      gap: spacing.xs,
    },
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.sm,
    },
    readyActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    readyAction: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
    transport: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    secondaryControl: (active: boolean, disabled: boolean) => ({
      minWidth: dimensions.minTouchTarget,
      minHeight: dimensions.minTouchTarget,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: spacing.xs,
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
    pillChip: {
      minHeight: dimensions.minTouchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: colors.bg.surfaceMuted,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    nowPlaying: {
      borderRadius: radius.md,
      backgroundColor: colors.bg.surfaceMuted,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
    },
    playbackStatus: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    playbackPhase: {
      flex: 1,
      minWidth: 0,
    },
    timelineWrap: {
      gap: spacing.xs,
    },
    timelineHitTarget: {
      minHeight: dimensions.minTouchTarget,
      justifyContent: 'center',
    },
    scrubberTrackWrap: {
      position: 'relative',
      height: spacing.md,
      justifyContent: 'center',
    },
    timelineTrack: {
      height: spacing.xs,
      borderRadius: radius.pill,
      backgroundColor: colors.border.default,
      overflow: 'hidden',
    },
    timelineFill: (percent: number) => ({
      height: '100%',
      width: `${percent}%`,
      borderRadius: radius.pill,
      backgroundColor: colors.action.primary,
    }),
    scrubberThumb: (percent: number, disabled: boolean) => ({
      position: 'absolute',
      left: `${percent}%`,
      marginLeft: -spacing.md / 2,
      width: spacing.md,
      height: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: disabled ? colors.text.disabled : colors.action.primary,
      borderWidth: borderWidths.focus,
      borderColor: colors.bg.surface,
    }),
    timeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
  }),
);
