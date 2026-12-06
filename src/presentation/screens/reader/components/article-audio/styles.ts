import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ spacing }) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: { flex: 1, minWidth: 0 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  setup: { alignSelf: 'flex-start' },
}));
