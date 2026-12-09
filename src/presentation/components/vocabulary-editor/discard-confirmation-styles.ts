import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, borderWidths, dimensions }) => ({
    scrim: { flex: 1, backgroundColor: colors.bg.overlay },
    backdrop: StyleSheet.absoluteFillObject,
    center: { flex: 1, justifyContent: 'center', padding: spacing.lg },
    panel: {
      flexGrow: 0,
      flexShrink: 1,
      alignSelf: 'center',
      width: '100%',
      maxWidth: dimensions.readerMaxWidth,
      borderRadius: radius.lg,
      backgroundColor: colors.bg.surface,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
    },
    content: { padding: spacing.lg },
  }),
);
