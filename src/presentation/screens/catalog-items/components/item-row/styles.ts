import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ colors, spacing }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderColor: colors.border.default,
    paddingVertical: spacing.md,
  },
  content: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    justifyContent: 'center',
    gap: spacing.xs,
  },
  trailing: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
