import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ spacing, colors, radius, dimensions }) => ({
    skeleton: {
      alignSelf: 'stretch',
      gap: spacing.md,
      paddingVertical: spacing.xl,
    },
    skeletonHeading: {
      height: spacing.xl,
      width: '60%',
      backgroundColor: colors.bg.surfaceMuted,
      borderRadius: radius.sm,
    },
    skeletonLine: {
      height: spacing.lg,
      backgroundColor: colors.bg.surfaceMuted,
      borderRadius: radius.sm,
    },
    skeletonCard: {
      height: dimensions.headerHeight * 2,
      backgroundColor: colors.bg.surfaceMuted,
      borderRadius: radius.lg,
      marginTop: spacing.md,
    },
    loading: { alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  }),
);
