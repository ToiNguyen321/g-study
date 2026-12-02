import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, borderWidths }) => ({
    bar: {
      flexDirection: 'row',
      gap: spacing.sm,
      paddingHorizontal: spacing.sm,
      paddingTop: spacing.xs,
      backgroundColor: colors.bg.surface,
      borderTopColor: colors.border.default,
      borderTopWidth: borderWidths.default,
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: dimensions.tabBarHeight - spacing.xs,
      borderRadius: radius.sm,
      padding: spacing.sm,
    },
    selected: { backgroundColor: colors.action.selected },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
  }),
);
