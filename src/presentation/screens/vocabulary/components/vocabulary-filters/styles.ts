import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ spacing }) => ({
  container: { gap: spacing.md },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
  },
  summary: { flex: 1, minWidth: 0 },
}));
