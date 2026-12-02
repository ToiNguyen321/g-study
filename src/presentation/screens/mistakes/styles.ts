import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ spacing }) => ({
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  list: { flex: 1 },
  listContent: {
    gap: spacing.md,
    paddingTop: spacing.lg,
  },
}));
