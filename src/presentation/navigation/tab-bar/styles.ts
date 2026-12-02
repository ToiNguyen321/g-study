import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, borderWidths }) => ({
    bar: {
      flexDirection: 'row',
      gap: spacing.xs,
      paddingHorizontal: spacing.xs,
      paddingTop: spacing.xs,
      paddingBottom: spacing.xs,
      backgroundColor: colors.bg.surface,
      borderTopColor: colors.border.default,
      borderTopWidth: borderWidths.default,
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      minHeight: dimensions.tabBarHeight - spacing.xs,
      borderRadius: radius.md,
      paddingHorizontal: 2,
      paddingVertical: spacing.xs,
    },
    pill: {
      paddingHorizontal: spacing.md,
      paddingVertical: 3,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    selected: { backgroundColor: colors.action.selected },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
  }),
);
