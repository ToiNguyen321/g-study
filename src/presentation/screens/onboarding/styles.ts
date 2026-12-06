import { StyleSheet } from 'react-native-unistyles';
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, dimensions }) => ({
    content: {
      gap: spacing.xxl,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xl,
    },
    brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    brandMark: {
      width: dimensions.minTouchTarget,
      height: dimensions.minTouchTarget,
      borderRadius: radius.lg,
      backgroundColor: colors.action.selected,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headline: { gap: spacing.lg },
    footer: { gap: spacing.sm },
    privacy: {
      flexDirection: 'row',
      gap: spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
  }),
);
