import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ colors, spacing, radius }) => ({
  clock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.bg.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
}));
