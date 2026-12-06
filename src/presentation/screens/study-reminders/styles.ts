import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ colors, spacing, radius }) => ({
  hero: { gap: spacing.md },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.lg,
    padding: spacing.md,
    backgroundColor: colors.action.selected,
  },
  status: {
    alignSelf: 'flex-start',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.bg.surfaceMuted,
  },
  active: { backgroundColor: colors.status.successSoft },
}));
