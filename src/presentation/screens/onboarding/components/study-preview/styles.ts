import { StyleSheet } from 'react-native-unistyles';

// Feature dimensions follow the T19 prototype; colors and text remain theme tokens.
const illustration = {
  halo: 230,
  cardMaxWidth: 330,
  minHeight: 300,
  radius: 18,
  play: 52,
};
export const styles = StyleSheet.create(
  ({ colors, spacing, radius, typography, borderWidths }) => ({
    art: {
      flexGrow: 0,
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: illustration.minHeight,
      paddingVertical: spacing.xl,
      gap: spacing.lg,
    },
    halo: {
      position: 'absolute',
      width: illustration.halo,
      height: illustration.halo,
      borderRadius: radius.pill,
      backgroundColor: colors.action.selected,
      opacity: 0.65,
    },
    card: {
      alignSelf: 'center',
      width: '100%',
      maxWidth: illustration.cardMaxWidth,
      padding: spacing.lg + spacing.xs,
      gap: spacing.sm,
      backgroundColor: colors.bg.surface,
      borderColor: colors.border.default,
      borderWidth: borderWidths.default,
      borderRadius: illustration.radius,
    },
    readerTilt: { transform: [{ rotate: '-3deg' }] },
    flashcardTilt: { transform: [{ rotate: '2deg' }] },
    paragraph: { gap: spacing.sm },
    annotatedLine: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'flex-end',
      gap: spacing.sm,
    },
    noteWord: { alignItems: 'flex-start', gap: spacing.xs, maxWidth: '100%' },
    sentence: { ...typography.body, color: colors.text.primary },
    highlight: {
      color: colors.action.onSelected,
      backgroundColor: colors.action.selected,
      fontWeight: '600',
    },
    divider: {
      height: borderWidths.default,
      backgroundColor: colors.border.default,
      marginVertical: spacing.xs,
    },
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    pill: {
      backgroundColor: colors.action.selected,
      borderRadius: radius.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
    },
    track: {
      height: spacing.xs,
      borderRadius: radius.pill,
      backgroundColor: colors.border.default,
      overflow: 'hidden',
    },
    trackFill: {
      width: '35%',
      height: '100%',
      backgroundColor: colors.action.primary,
    },
    player: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: spacing.xl,
      paddingVertical: spacing.sm,
    },
    play: {
      width: illustration.play,
      height: illustration.play,
      borderRadius: radius.pill,
      backgroundColor: colors.action.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    forward: { transform: [{ rotate: '180deg' }] },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.sm,
    },
  }),
);
