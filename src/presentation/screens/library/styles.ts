import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ spacing }) => ({
  list: { flex: 1 },
  listContent: {
    gap: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  headerSection: {
    gap: spacing.sm,
  },
  statusSection: {
    paddingTop: spacing.md,
  },
}));
