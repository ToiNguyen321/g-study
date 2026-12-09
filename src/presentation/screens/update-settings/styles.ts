import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ spacing, colors, radius, borderWidths, dimensions }) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.md,
    },
    copy: { flex: 1, minWidth: 0 },
    muted: {
      padding: spacing.md,
      backgroundColor: colors.bg.surfaceMuted,
      borderRadius: radius.md,
      gap: spacing.xs,
    },
    destinations: {
      backgroundColor: colors.bg.surface,
      borderRadius: radius.lg,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      padding: spacing.md,
      gap: spacing.sm,
    },
    destination: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
      padding: spacing.sm,
    },
  }),
);
