import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ spacing, colors, radius }) => ({
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeline: {
    height: spacing.sm,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.bg.surfaceMuted,
  },
  elapsed: (percent: number) => ({
    height: '100%',
    width: `${percent}%`,
    backgroundColor: colors.action.primary,
  }),
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
