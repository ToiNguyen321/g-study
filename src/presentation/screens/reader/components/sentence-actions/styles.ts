import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ spacing }) => ({
  container: { alignItems: 'stretch', gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  translation: { flex: 1, minWidth: 0 },
  icons: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    marginStart: 'auto',
    flexShrink: 0,
    alignItems: 'center',
    gap: spacing.xs,
  },
}));
