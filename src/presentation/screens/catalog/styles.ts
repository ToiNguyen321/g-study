import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ spacing }) => ({
  list: { flex: 1 },
  controls: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  sectionHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
}));
