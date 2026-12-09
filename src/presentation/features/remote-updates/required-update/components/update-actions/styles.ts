import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ colors, spacing }) => ({
  actions: {
    backgroundColor: colors.bg.screen,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
}));
