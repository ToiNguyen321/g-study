import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ colors, spacing, radius }) => ({
  track: {
    height: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.surfaceMuted,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: colors.action.primary,
  },
}));
