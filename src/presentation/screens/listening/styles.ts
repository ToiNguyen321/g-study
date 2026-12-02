import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ spacing }) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
