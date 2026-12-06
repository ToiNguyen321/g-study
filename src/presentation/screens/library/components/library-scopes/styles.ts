import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, dimensions, borderWidths, radius }) => ({
    tabs: {
      flexDirection: 'row',
      borderBottomWidth: borderWidths.default,
      borderBottomColor: colors.border.default,
      gap: spacing.lg,
    },
    tab: {
      flex: 1,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      minHeight: dimensions.minTouchTarget,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.sm,
      borderBottomWidth: borderWidths.focus,
      borderBottomColor: 'transparent',
      borderTopLeftRadius: radius.sm,
      borderTopRightRadius: radius.sm,
    },
    selected: { borderBottomColor: colors.action.primary },
    pressed: { backgroundColor: colors.bg.surfaceMuted },
  }),
);
