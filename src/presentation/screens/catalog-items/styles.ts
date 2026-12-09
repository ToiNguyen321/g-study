import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ spacing }) => ({
  list: { flex: 1 },
  controls: {
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  search: { flex: 1, minWidth: 0 },
  content: { paddingVertical: spacing.sm },
  summary: { paddingBottom: spacing.md, gap: spacing.md },
}));
