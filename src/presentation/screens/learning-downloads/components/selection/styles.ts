import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ spacing, dimensions, colors, borderWidths }) => ({
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    topic: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: dimensions.minTouchTarget,
      paddingVertical: spacing.md,
      borderTopWidth: borderWidths.default,
      borderColor: colors.border.default,
    },
    topicCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  }),
);
