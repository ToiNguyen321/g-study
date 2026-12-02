import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, spacing, borderWidths }) => ({
    header: {
      backgroundColor: colors.bg.surface,
      borderBottomColor: colors.border.default,
      borderBottomWidth: borderWidths.default,
    },
    content: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: dimensions.headerHeight,
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    titles: { flex: 1, minWidth: 0, justifyContent: 'center' },
  }),
);
