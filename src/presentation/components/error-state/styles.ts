import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions }) => ({
    content: { gap: spacing.lg },
    icon: {
      width: dimensions.headerHeight,
      height: dimensions.headerHeight,
      borderRadius: radius.lg,
      backgroundColor: colors.status.errorSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: { gap: spacing.sm, flexShrink: 1 },
    actions: { gap: spacing.sm },
    banner: {
      backgroundColor: colors.status.errorSoft,
      borderRadius: radius.md,
      padding: spacing.lg,
      gap: spacing.md,
    },
    bannerHeading: {
      flexDirection: 'row',
      gap: spacing.md,
      alignItems: 'flex-start',
    },
    bannerCopy: { flex: 1, gap: spacing.xs },
  }),
);
