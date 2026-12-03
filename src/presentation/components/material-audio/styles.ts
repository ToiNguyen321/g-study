import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ spacing, colors, radius, dimensions }) => ({
    header: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.sm,
    },
    transport: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    nowPlaying: {
      borderRadius: radius.md,
      backgroundColor: colors.bg.surfaceMuted,
      padding: spacing.sm,
    },
    timelineHitTarget: {
      minHeight: dimensions.minTouchTarget,
      justifyContent: 'center',
    },
    timelineTrack: {
      height: spacing.sm,
      borderRadius: radius.pill,
      backgroundColor: colors.bg.surfaceMuted,
      overflow: 'hidden',
    },
    timelineFill: (fraction: number) => ({
      height: '100%',
      width: `${fraction * 100}%`,
      backgroundColor: colors.action.primary,
    }),
  }),
);
