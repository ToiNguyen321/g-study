import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, borderWidths }) => ({
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
    link: {
      flex: 1,
      flexBasis: '40%',
      minHeight: dimensions.minTouchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      borderRadius: radius.md,
      padding: spacing.md,
      backgroundColor: colors.bg.surface,
    },
    copy: { flex: 1, minWidth: 0 },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
  }),
);
