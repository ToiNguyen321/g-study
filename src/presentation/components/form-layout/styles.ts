import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ spacing, colors, borderWidths }) => ({
    root: { flex: 1, minHeight: 0 },
    scroll: { flex: 1 },
    content: { padding: spacing.lg },
    footer: {
      flexShrink: 0,
      padding: spacing.lg,
      borderTopWidth: borderWidths.default,
      borderTopColor: colors.border.default,
      backgroundColor: colors.bg.surface,
    },
  }),
);
