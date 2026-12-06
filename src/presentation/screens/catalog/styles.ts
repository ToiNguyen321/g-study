import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ spacing }) => ({
  list: { flex: 1 },
  content: { gap: spacing.lg, paddingVertical: spacing.xl },
  sectionHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  // Native horizontal indicators have their own breathing room beneath filter controls.
  filterRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
}));
