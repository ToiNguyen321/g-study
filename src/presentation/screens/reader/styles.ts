import type {
  HighlightColor,
  ReadingFontSize,
  ReadingLineSpacing,
} from '@/domain/entities/reader/reader';
import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(
  ({ colors, spacing, radius, borderWidths, dimensions, typography }) => ({
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    readingProgress: {
      gap: spacing.xs,
    },
    progressTrack: {
      height: spacing.xs,
      backgroundColor: colors.bg.surfaceMuted,
      borderRadius: radius.pill,
      overflow: 'hidden',
    },
    progressFill: (progress: number) => ({
      width: `${progress * 100}%` as const,
      height: '100%',
      backgroundColor: colors.action.primary,
    }),
    list: { flex: 1 },
    listContent: { gap: spacing.lg, paddingVertical: spacing.md },
    sentenceCard: {
      paddingVertical: spacing.xs,
    },
    sentence: {
      minHeight: dimensions.minTouchTarget,
      borderStartWidth: borderWidths.focus,
      borderStartColor: 'transparent',
      paddingStart: spacing.sm,
      paddingVertical: spacing.xs,
      justifyContent: 'center',
      borderRadius: radius.sm,
    },
    current: {
      borderStartColor: colors.border.focus,
      backgroundColor: colors.bg.surface,
      paddingEnd: spacing.sm,
    },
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
    highlightColor: (color: HighlightColor) => ({
      backgroundColor: colors.highlight[color].background,
      color: colors.highlight[color].foreground,
    }),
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
    colorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    swatch: (color: HighlightColor, selected: boolean) => ({
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: colors.highlight[color].swatch,
      borderWidth: selected ? borderWidths.focus : borderWidths.default,
      borderColor: selected ? colors.text.primary : colors.border.default,
      alignItems: 'center',
      justifyContent: 'center',
    }),
    paletteOption: {
      width: dimensions.minTouchTarget,
      height: dimensions.minTouchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sentenceToolsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    sentenceStatus: { flexShrink: 1 },
    annotationChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.bg.surface,
      borderWidth: borderWidths.default,
      borderColor: colors.border.default,
      minHeight: dimensions.minTouchTarget,
    },
    annotationDot: (color: HighlightColor) => ({
      width: 12,
      height: 12,
      borderRadius: radius.pill,
      backgroundColor: colors.highlight[color].swatch,
    }),
    modeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    sentenceActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    translateAllBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingTop: spacing.xs,
    },
    translationBox: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.bg.surfaceMuted,
      borderStartWidth: borderWidths.focus,
      borderStartColor: colors.action.primary,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: spacing.xs,
      borderTopWidth: borderWidths.default,
      borderTopColor: colors.border.default,
    },
    footerActions: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.xs,
    },
  }),
);
