import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, dimensions, radius, spacing, borderWidths }) => ({
    optionsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    deckRow: {
      minHeight: dimensions.minTouchTarget,
      borderRadius: radius.md,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surface,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    deckRowPressed: {
      backgroundColor: colors.bg.surfaceMuted,
    },
    deckMeta: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
  }),
);
