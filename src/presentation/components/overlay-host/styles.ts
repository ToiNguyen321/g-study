import { StyleSheet } from 'react-native-unistyles';
import type { AppTheme } from '@/styles/theme';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions }) => ({
    root: { flex: 1 },
    backdrop: StyleSheet.absoluteFillObject,
    scrim: { backgroundColor: colors.bg.overlay },
    sheetBackdrop: { backgroundColor: colors.bg.overlay },
    safeArea: { flex: 1 },
    center: {
      flex: 1,
      justifyContent: 'center',
      padding: spacing.lg,
      paddingTop: dimensions.headerHeight + spacing.lg,
    },
    panel: { backgroundColor: colors.bg.surface },
    fullscreen: { flex: 1 },
    popup: {
      alignSelf: 'center',
      width: '100%',
      maxWidth: dimensions.contentMaxWidth,
      maxHeight: '100%',
      borderRadius: radius.lg,
      overflow: 'hidden',
    },
    controls: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: dimensions.headerHeight,
      paddingHorizontal: spacing.lg,
    },
    title: { flex: 1, minWidth: 0 },
    closeOnly: { marginStart: 'auto' },
    content: { padding: spacing.lg },
    sheetContent: { padding: spacing.lg },
    scroll: { flexGrow: 0, flexShrink: 1 },
    toastOverlay: { position: 'absolute', top: 0, left: 0, right: 0 },
    toastContainer: { padding: spacing.lg },
    toastRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  }),
);

export function bottomSheetProps({ colors, radius }: AppTheme) {
  return {
    backgroundStyle: {
      backgroundColor: colors.bg.surface,
      borderRadius: radius.lg,
    },
    handleIndicatorStyle: { backgroundColor: colors.border.control },
  };
}
