import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create(theme => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg.screen,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  subHeaderWrap: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xs,
    gap: theme.spacing.sm,
    alignSelf: 'center',
    width: '100%',
    maxWidth: theme.dimensions.contentMaxWidth,
  },
  modeSegmented: {
    flexDirection: 'row',
    backgroundColor: theme.colors.bg.surfaceMuted,
    borderRadius: theme.radius.lg,
    padding: 3,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: theme.dimensions.minTouchTarget,
    borderRadius: theme.radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
  },
  modeTabActive: {
    backgroundColor: theme.colors.bg.surface,
    borderWidth: theme.borderWidths.default,
    borderColor: theme.colors.border.default,
  },
  scopeChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  scopeChip: {
    minHeight: 34,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.bg.surface,
    borderWidth: theme.borderWidths.default,
    borderColor: theme.colors.border.default,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  scopeChipActive: {
    backgroundColor: theme.colors.action.selected,
    borderColor: theme.colors.action.primary,
  },
  content: {
    flexGrow: 1,
    gap: theme.spacing.md,
    justifyContent: 'space-between',
  },
  studyContent: {
    flex: 1,
    minHeight: 0,
    gap: theme.spacing.sm,
  },
  deckSummary: {
    gap: theme.spacing.sm,
  },
  deckBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.bg.surfaceMuted,
    overflow: 'hidden',
  },
  // Animated owns width. A second 100% width in Unistyles can override its native updates.
  progressFill: {
    height: '100%',
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.action.primary,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.bg.surface,
    borderRadius: theme.radius.lg,
    borderWidth: theme.borderWidths.default,
    borderColor: theme.colors.border.default,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: theme.colors.border.default,
  },
  statLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  statDot: {
    width: 8,
    height: 8,
    borderRadius: theme.radius.pill,
  },
  statDotLearning: {
    backgroundColor: theme.colors.status.warning,
  },
  statDotDue: {
    backgroundColor: theme.colors.status.info,
  },
  statDotMastered: {
    backgroundColor: theme.colors.status.success,
  },
  deckStack: {
    flex: 1,
    minHeight: 0,
    justifyContent: 'center',
    paddingVertical: theme.spacing.xs,
  },
  setupOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  motionCard: {
    flex: 1,
    minHeight: 0,
  },
  cardFace: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backfaceVisibility: 'hidden',
  },
  deckLayer: {
    position: 'absolute',
    left: theme.spacing.sm,
    right: theme.spacing.sm,
    bottom: 0,
    top: theme.spacing.xs,
    borderRadius: theme.radius.xl,
    backgroundColor: theme.colors.bg.surface,
    borderWidth: theme.borderWidths.default,
    borderColor: theme.colors.border.default,
  },
  cardPressable: {
    flex: 1,
    borderRadius: theme.radius.xl,
  },
  cardFrontViewport: {
    borderRadius: theme.radius.xl,
    backgroundColor: theme.colors.action.primary,
    overflow: 'hidden',
  },
  cardFront: {
    flexGrow: 1,
    padding: theme.spacing.lg,
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  cardFrontTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  frontChipGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  frontChip: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.pill,
    borderWidth: theme.borderWidths.default,
    borderColor: theme.colors.action.onPrimary,
  },
  cardFrontCenter: {
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.md,
  },
  hintBox: {
    backgroundColor: theme.colors.bg.surface,
    borderRadius: theme.radius.lg,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    gap: 2,
    width: '100%',
  },
  cardFrontBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  frontPrompt: {
    flex: 1,
  },
  frontActionCircle: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.pill,
    borderWidth: theme.borderWidths.default,
    borderColor: theme.colors.action.onPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBack: {
    borderRadius: theme.radius.xl,
    backgroundColor: theme.colors.bg.surface,
    borderWidth: theme.borderWidths.default,
    borderColor: theme.colors.border.default,
    overflow: 'hidden',
  },
  cardBackHeader: {
    backgroundColor: theme.colors.action.primary,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  cardBackHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  cardBackHeaderText: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  cardBackBody: {
    flexGrow: 1,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  cardBackScroll: {
    flex: 1,
    minHeight: 0,
  },
  backSection: {
    gap: theme.spacing.xs,
  },
  ebbinghausBadge: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.xs,
    paddingTop: theme.spacing.sm,
    borderTopWidth: theme.borderWidths.default,
    borderTopColor: theme.colors.border.default,
  },
  dockSection: {
    flexShrink: 0,
    gap: theme.spacing.sm,
    paddingTop: theme.spacing.xs,
  },
  utilityBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  utilitySideButton: (active = false, disabled = false) => ({
    minWidth: theme.dimensions.minTouchTarget,
    minHeight: theme.dimensions.minTouchTarget,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.pill,
    backgroundColor: disabled
      ? theme.colors.bg.disabled
      : active
      ? theme.colors.action.selected
      : theme.colors.bg.surface,
    borderWidth: theme.borderWidths.default,
    borderColor: disabled
      ? theme.colors.border.default
      : active
      ? theme.colors.action.primary
      : theme.colors.border.default,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
  }),
  utilitySideSpacer: {
    minWidth: theme.dimensions.minTouchTarget,
    minHeight: theme.dimensions.minTouchTarget,
  },
  utilityFlipButton: (primary: boolean, disabled: boolean) => ({
    flex: 1,
    minHeight: theme.dimensions.minTouchTarget,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.radius.pill,
    backgroundColor: disabled
      ? theme.colors.bg.disabled
      : primary
      ? theme.colors.action.primary
      : theme.colors.bg.surface,
    borderWidth: theme.borderWidths.default,
    borderColor: disabled
      ? theme.colors.border.default
      : primary
      ? theme.colors.action.primary
      : theme.colors.border.default,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  }),
  utilityPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  ratingGrid: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  ratingButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    borderRadius: theme.radius.lg,
    borderWidth: theme.borderWidths.default,
    borderColor: theme.colors.border.default,
    backgroundColor: theme.colors.bg.surface,
    overflow: 'hidden',
  },
  ratingAccentAgain: {
    height: 3,
    width: '100%',
    backgroundColor: theme.colors.status.error,
  },
  ratingAccentHard: {
    height: 3,
    width: '100%',
    backgroundColor: theme.colors.status.warning,
  },
  ratingAccentGood: {
    height: 3,
    width: '100%',
    backgroundColor: theme.colors.action.primary,
  },
  ratingAccentEasy: {
    height: 3,
    width: '100%',
    backgroundColor: theme.colors.status.success,
  },
  ratingButtonContent: {
    flex: 1,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  ratingButtonDisabled: {
    backgroundColor: theme.colors.bg.disabled,
    borderColor: theme.colors.border.default,
  },
  ratingPressed: {
    transform: [{ scale: 0.96 }],
  },
  ratingButtonAgain: {
    backgroundColor: theme.colors.status.errorSoft,
    borderColor: theme.colors.status.error,
  },
  ratingButtonHard: {
    backgroundColor: theme.colors.status.warningSoft,
    borderColor: theme.colors.status.warning,
  },
  ratingButtonGood: {
    backgroundColor: theme.colors.action.selected,
    borderColor: theme.colors.action.primary,
  },
  ratingButtonEasy: {
    backgroundColor: theme.colors.status.successSoft,
    borderColor: theme.colors.status.success,
  },
  deckPopupRoot: {
    flex: 1,
    gap: theme.spacing.md,
  },
  deckPickerControls: {
    paddingHorizontal: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  deckPopupList: {
    flexGrow: 0,
    flexShrink: 1,
    maxHeight: 320,
  },
  deckPopupContent: {
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.md,
  },
  deckItemButton: {
    minHeight: theme.dimensions.minTouchTarget,
    borderRadius: theme.radius.md,
    borderWidth: theme.borderWidths.default,
    borderColor: theme.colors.border.default,
    backgroundColor: theme.colors.bg.surface,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  deckItemButtonSelected: {
    backgroundColor: theme.colors.action.selected,
    borderColor: theme.colors.action.primary,
  },
  deckItemTitleWrap: {
    flex: 1,
    gap: 2,
  },
  statsMetricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  statsMetricTile: {
    width: '48.5%',
    flexGrow: 1,
    backgroundColor: theme.colors.bg.surfaceMuted,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  assessmentBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.pill,
  },
  assessmentExcellent: {
    backgroundColor: theme.colors.status.successSoft,
  },
  assessmentGood: {
    backgroundColor: theme.colors.action.selected,
  },
  assessmentWarning: {
    backgroundColor: theme.colors.status.warningSoft,
  },
  assessmentEmpty: {
    backgroundColor: theme.colors.bg.surfaceMuted,
  },
  chartContainer: {
    gap: theme.spacing.xs,
    paddingTop: theme.spacing.xs,
  },
  chartDaysRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  chartPointChip: {
    backgroundColor: theme.colors.bg.surfaceMuted,
    borderRadius: theme.radius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2,
  },
  stageBarTrack: {
    height: 10,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.bg.surfaceMuted,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  stageBarSegmentNew: (percent: number) => ({
    width: `${Math.max(0, percent)}%`,
    height: '100%',
    backgroundColor: theme.colors.border.control,
  }),
  stageBarSegmentLearning: (percent: number) => ({
    width: `${Math.max(0, percent)}%`,
    height: '100%',
    backgroundColor: theme.colors.status.warning,
  }),
  stageBarSegmentReviewing: (percent: number) => ({
    width: `${Math.max(0, percent)}%`,
    height: '100%',
    backgroundColor: theme.colors.status.info,
  }),
  stageBarSegmentMastered: (percent: number) => ({
    width: `${Math.max(0, percent)}%`,
    height: '100%',
    backgroundColor: theme.colors.status.success,
  }),
  stageLegendGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  stageLegendItem: {
    width: '47%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.xs,
  },
  stageLegendLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  stageDotNew: {
    backgroundColor: theme.colors.border.control,
  },
  stageDotLearning: {
    backgroundColor: theme.colors.status.warning,
  },
  stageDotReviewing: {
    backgroundColor: theme.colors.status.info,
  },
  stageDotMastered: {
    backgroundColor: theme.colors.status.success,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  historyPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.bg.surfaceMuted,
    gap: 2,
  },
}));
