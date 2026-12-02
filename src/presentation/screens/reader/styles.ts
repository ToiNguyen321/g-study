import type {
  ReadingFontSize,
  ReadingLineSpacing,
} from '@/domain/entities/reader/reader';
import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, borderWidths, dimensions, typography }) => ({
    list: { flex: 1 },
    listContent: { gap: spacing.lg, paddingVertical: spacing.md },
    sentence: {
      minHeight: dimensions.minTouchTarget,
      borderStartWidth: borderWidths.focus,
      borderStartColor: 'transparent',
      paddingStart: spacing.sm,
      justifyContent: 'center',
    },
    current: { borderStartColor: colors.border.focus },
    reading: (fontSize: ReadingFontSize, lineSpacing: ReadingLineSpacing) => ({
      ...typography.reading,
      color: colors.text.primary,
      fontSize,
      lineHeight:
        Math.round(
          (typography.reading.lineHeight * fontSize) /
            typography.reading.fontSize,
        ) +
        { compact: -spacing.xs, standard: 0, wide: spacing.sm }[lineSpacing],
    }),
    rubyLine: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'flex-end',
    },
    rubyWord: { maxWidth: '100%', minWidth: 0, flexShrink: 0 },
    rubyNote: { ...typography.caption, color: colors.text.secondary },
    annotation: {
      color: colors.action.onSelected,
      backgroundColor: colors.action.selected,
      textDecorationLine: 'underline',
    },
    annotationMarker: { textDecorationLine: 'underline', fontWeight: '600' },
    new: {
      backgroundColor: colors.vocabulary.new.background,
      color: colors.vocabulary.new.foreground,
      textDecorationLine: 'underline',
      textDecorationStyle: 'dotted',
    },
    learning: {
      backgroundColor: colors.vocabulary.learning.background,
      color: colors.vocabulary.learning.foreground,
      textDecorationLine: 'underline',
    },
    familiar: {
      backgroundColor: colors.vocabulary.familiar.background,
      color: colors.vocabulary.familiar.foreground,
      textDecorationLine: 'underline',
      textDecorationStyle: 'double',
    },
    mastered: {
      backgroundColor: colors.vocabulary.mastered.background,
      color: colors.vocabulary.mastered.foreground,
    },
    word: {
      justifyContent: 'center',
      minWidth: dimensions.minTouchTarget,
      minHeight: dimensions.minTouchTarget,
      marginEnd: spacing.xs,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.md,
      borderColor: colors.border.control,
      borderWidth: borderWidths.default,
    },
    selectedWord: {
      backgroundColor: colors.action.selected,
      borderColor: colors.action.onSelected,
    },
    progressTrack: {
      height: spacing.sm,
      backgroundColor: colors.bg.surfaceMuted,
      borderRadius: radius.pill,
      overflow: 'hidden',
    },
    progressFill: { flex: 1, backgroundColor: colors.action.primary },
    modeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    footer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: borderWidths.default,
      borderTopColor: colors.border.default,
    },
  }),
);
