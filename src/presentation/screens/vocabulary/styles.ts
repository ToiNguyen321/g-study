import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ spacing }) => ({
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  list: { flex: 1 },
  listContent: { gap: spacing.lg, paddingVertical: spacing.xl },
}));
