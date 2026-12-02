import { StyleSheet } from 'react-native-unistyles';

export const widths = StyleSheet.create(({ spacing }) => ({
  none: { width: spacing.none },
  xs: { width: spacing.xs },
  sm: { width: spacing.sm },
  md: { width: spacing.md },
  lg: { width: spacing.lg },
  xl: { width: spacing.xl },
  xxl: { width: spacing.xxl },
  xxxl: { width: spacing.xxxl },
}));

export const heights = StyleSheet.create(({ spacing }) => ({
  none: { height: spacing.none },
  xs: { height: spacing.xs },
  sm: { height: spacing.sm },
  md: { height: spacing.md },
  lg: { height: spacing.lg },
  xl: { height: spacing.xl },
  xxl: { height: spacing.xxl },
  xxxl: { height: spacing.xxxl },
}));
