import { StyleSheet } from 'react-native-unistyles';

/** Scrollbar owns the full safe viewport; inner content and the pinned footer own their padding. */
export const styles = StyleSheet.create(({ spacing }) => ({
  scroll: { flex: 1 },
  content: { paddingVertical: spacing.lg },
  previewContent: { gap: spacing.lg, paddingVertical: spacing.lg },
  footer: { paddingVertical: spacing.md },
}));
