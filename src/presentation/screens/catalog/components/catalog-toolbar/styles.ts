import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ colors, radius, spacing }) => ({
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
  },
  summary: { flex: 1, minWidth: 0 },
  panel: {
    backgroundColor: colors.bg.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
}));
