import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(({ colors, spacing, dimensions }) => ({
  screen: { flex: 1, backgroundColor: colors.bg.screen },
  content: {
    alignSelf: 'center',
    width: '100%',
  },
  defaultWidth: { maxWidth: dimensions.contentMaxWidth },
  readerWidth: { maxWidth: dimensions.readerMaxWidth },
  fill: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  none: { padding: spacing.none },
  sm: { padding: spacing.sm },
  md: { padding: spacing.md },
  lg: { padding: spacing.lg },
  responsivePadding: { padding: { phone: spacing.lg, tablet: spacing.xl } },
}));
