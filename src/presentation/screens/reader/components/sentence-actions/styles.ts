import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ spacing }) => ({
  container: { alignItems: 'stretch', gap: spacing.xs },
  icons: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignSelf: 'flex-end',
    alignItems: 'center',
    gap: spacing.xs,
  },
}));
