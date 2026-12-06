import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, borderWidths, radius, spacing, dimensions }) => ({
    collection: {
      backgroundColor: colors.bg.surface,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      borderRadius: radius.lg,
      overflow: 'hidden',
    },
    heading: {
      minHeight: dimensions.minTouchTarget,
      padding: spacing.md,
      flexDirection: 'row',
      gap: spacing.md,
      alignItems: 'center',
    },
    icon: {
      padding: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.action.selected,
    },
    copy: { flex: 1, minWidth: 0, gap: spacing.xs },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
    body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  }),
);
