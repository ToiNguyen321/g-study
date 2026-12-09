import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(theme => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  bell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    minHeight: 48,
    minWidth: 48,
  },
}));
