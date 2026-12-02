import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ spacing }) => ({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
}));
