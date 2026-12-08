import { StyleSheet } from 'react-native-unistyles';

const pagination = { dot: 6, activeWidth: 22 };
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions }) => ({
    content: { flex: 1, paddingHorizontal: spacing.xl },
    viewport: { flex: 1 },
    scrollContent: { flexGrow: 1 },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
      paddingTop: spacing.sm,
    },
    slide: {
      flexGrow: 1,
      justifyContent: 'center',
      gap: spacing.xl,
      paddingBottom: spacing.lg,
    },
    copy: { gap: spacing.md, paddingVertical: spacing.sm },
    footer: {
      gap: spacing.sm,
      paddingHorizontal: spacing.xl,
      paddingBottom: spacing.lg,
      backgroundColor: colors.bg.screen,
    },
    dots: {
      minHeight: dimensions.minTouchTarget,
      flexDirection: 'row',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.lg,
    },
    dot: {
      width: pagination.dot,
      height: pagination.dot,
      borderRadius: radius.pill,
      backgroundColor: colors.border.control,
    },
    activeDot: {
      width: pagination.activeWidth,
      backgroundColor: colors.action.primary,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.lg,
    },
    backAction: { width: dimensions.minTouchTarget * 2 },
    primarySlot: { flex: 1, alignItems: 'flex-end' },
    finalAction: {
      maxWidth: '100%',
      borderRadius: radius.pill,
      overflow: 'hidden',
    },
    nextPosition: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      right: 0,
      justifyContent: 'center',
    },
    roundAction: {
      width: dimensions.minTouchTarget,
      borderRadius: radius.pill,
      overflow: 'hidden',
    },
    hiddenAction: { opacity: 0 },
  }),
);
