import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ colors, spacing, dimensions }) => ({
  screen: { flex: 1, backgroundColor: colors.bg.screen },
  content: {
    alignSelf: 'center',
    width: '100%',
  },
  defaultWidth: { maxWidth: dimensions.contentMaxWidth },
  readerWidth: { maxWidth: dimensions.readerMaxWidth },
  column: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: dimensions.contentMaxWidth,
    paddingHorizontal: { phone: spacing.lg, tablet: spacing.xl },
  },
  fill: { flex: 1 },
  footer: { backgroundColor: colors.bg.surface, flexShrink: 0 },
  scrollContent: { flexGrow: 1 },
  none: { padding: spacing.none },
  sm: { padding: spacing.sm },
  md: { padding: spacing.md },
  lg: { padding: spacing.lg },
  vertical: { paddingVertical: { phone: spacing.lg, tablet: spacing.xl } },
  responsivePadding: { padding: { phone: spacing.lg, tablet: spacing.xl } },
}));
