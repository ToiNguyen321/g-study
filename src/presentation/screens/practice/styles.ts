import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ colors, radius, spacing }) => ({
  modeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.action.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
}));
