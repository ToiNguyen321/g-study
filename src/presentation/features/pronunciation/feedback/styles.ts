import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(theme => ({
  words: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  chip: {
    minHeight: theme.dimensions.minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.sm,
    borderRadius: theme.radius.sm,
    borderWidth: theme.borderWidths.default,
    borderColor: theme.colors.border.default,
    backgroundColor: theme.colors.bg.surface,
  },
  selected: {
    borderColor: theme.colors.action.primary,
    backgroundColor: theme.colors.action.selected,
  },
}));
