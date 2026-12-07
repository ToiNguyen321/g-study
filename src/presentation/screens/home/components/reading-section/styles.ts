import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing }) => ({
    badge: {
      alignSelf: 'flex-start',
      alignItems: 'center',
      justifyContent: 'center',
      width: dimensions.minTouchTarget,
      height: dimensions.minTouchTarget,
      backgroundColor: colors.action.selected,
      borderRadius: radius.md,
    },
    progressTrack: {
      height: spacing.sm,
      borderRadius: radius.pill,
      backgroundColor: colors.bg.surfaceMuted,
      overflow: 'hidden',
    },
    progressFill: (percent: number) => ({
      height: '100%',
      width: `${percent}%`,
      backgroundColor: colors.action.primary,
    }),
  }),
);
