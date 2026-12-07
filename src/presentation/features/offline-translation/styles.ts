import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ spacing }) => ({
  attribution: { gap: spacing.xs, alignItems: 'flex-start' },
  // Official Google asset dimensions; do not stretch, recolor or redraw the word mark.
  badge: { width: 176, height: 16 },
}));
