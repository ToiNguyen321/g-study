import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(({ spacing, dimensions }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: dimensions.minTouchTarget,
  },
  copy: { flex: 1, gap: spacing.xs },
  switchTarget: {
    minHeight: dimensions.minTouchTarget,
    minWidth: dimensions.minTouchTarget,
    justifyContent: 'center',
    alignItems: 'center',
  },
}));
