import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ colors, spacing, radius }) => ({
  root: { gap: spacing.lg },
  // Behind the transparent wheel, preserving opaque semantic contrast in both themes.
  selection: (height: number) => ({
    position: 'absolute',
    top: '50%',
    marginTop: -height / 2,
    height,
    left: 0,
    right: 0,
    backgroundColor: colors.bg.surfaceMuted,
    borderRadius: radius.md,
  }),
  item: { flex: 1, justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: spacing.md },
  action: { flex: 1 },
}));
