import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ spacing, dimensions, borderWidths, colors }) => ({
    container: { flex: 1, gap: spacing.md },
    heading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: dimensions.minTouchTarget,
      paddingVertical: spacing.md,
      gap: spacing.sm,
      borderBottomWidth: borderWidths.default,
      borderColor: colors.border.default,
    },
    label: { flex: 1, minWidth: 0 },
  }),
);
