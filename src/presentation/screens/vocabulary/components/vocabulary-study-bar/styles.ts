import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, borderWidths }) => ({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      backgroundColor: colors.action.selected,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: radius.lg,
    },
    pressed: {
      opacity: 0.9,
    },
    iconBadge: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: colors.bg.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    trailing: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
  }),
);
