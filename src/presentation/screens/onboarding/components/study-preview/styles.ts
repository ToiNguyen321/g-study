import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions }) => ({
    panel: {
      backgroundColor: colors.bg.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border.default,
      padding: spacing.xl,
      gap: spacing.lg,
    },
    row: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
    icon: {
      width: dimensions.minTouchTarget,
      height: dimensions.minTouchTarget,
      borderRadius: radius.md,
      backgroundColor: colors.bg.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: { flex: 1, gap: spacing.xs },
    connector: {
      marginLeft: spacing.xl,
      width: 1,
      height: spacing.md,
      backgroundColor: colors.border.default,
    },
  }),
);
