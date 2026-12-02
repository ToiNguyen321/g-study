import type { StaticScreenProps } from '@react-navigation/native';
import { Pressable, ScrollView, View } from 'react-native';

import {
  reviewRatings,
  type ReviewCard,
  type ReviewRating,
} from '@/domain/entities/review/review';
import { translate, type TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { reviewErrorKey } from '@/presentation/utils/review-error';

import {
  DeckPickerPopup,
  type DeckPickerTab,
} from './components/deck-picker-popup';
import { ReviewStatsPanel } from './components/review-stats-panel';
import { useReviewViewModel } from './hook';
import { styles } from './styles';

type ReviewRoute = StaticScreenProps<
  { materialId?: string; tag?: string } | undefined
>;

const ratingLabels: Record<ReviewRating, TranslationKey> = {
  again: 'review.rating.again',
  hard: 'review.rating.hard',
  good: 'review.rating.good',
  easy: 'review.rating.easy',
};

const cardTypeLabels: Record<ReviewCard['type'], TranslationKey> = {
  word: 'vocabulary.type.word',
  phrase: 'vocabulary.type.phrase',
  idiom: 'vocabulary.type.idiom',
};

function formatIntervalPreview(interval: {
  unit: 'minutes' | 'days';
  count: number;
}) {
  const unitLabel = translate(
    interval.unit === 'minutes'
      ? 'review.interval.minutes'
      : 'review.interval.days',
  );
  return `${interval.count} ${unitLabel}`;
}

function ratingButtonVariantStyle(rating: ReviewRating) {
  switch (rating) {
    case 'again':
      return styles.ratingButtonAgain;
    case 'hard':
      return styles.ratingButtonHard;
    case 'good':
      return styles.ratingButtonGood;
    case 'easy':
      return styles.ratingButtonEasy;
  }
}

function ratingTone(rating: ReviewRating) {
  switch (rating) {
    case 'again':
      return 'error' as const;
    case 'hard':
      return 'primary' as const;
    case 'good':
      return 'onSelected' as const;
    case 'easy':
      return 'success' as const;
  }
}

export function ReviewScreen({ route }: ReviewRoute) {
  const model = useReviewViewModel(route.params?.materialId, route.params?.tag);
  const { showPopup } = useOverlays();
  const deckTitle = model.selectedDeckLabel ?? translate('review.deck.all');
  const progressPercent =
    model.total > 0
      ? Math.round((model.completedCount / model.total) * 100)
      : 0;

  function openDeckPicker(initialTab?: DeckPickerTab) {
    const defaultTab: DeckPickerTab =
      initialTab ??
      (model.deckScope.kind === 'material'
        ? 'material'
        : model.deckScope.kind === 'topic'
        ? 'topic'
        : 'all');
    showPopup(
      ({ dismiss }) => (
        <DeckPickerPopup
          decks={model.decks}
          currentScope={model.deckScope}
          initialTab={defaultTab}
          onSelectAll={() => {
            dismiss();
            model.selectAllDecks();
          }}
          onSelectMaterial={materialId => {
            dismiss();
            model.selectMaterial(materialId);
          }}
          onSelectTopic={tag => {
            dismiss();
            model.selectTopic(tag);
          }}
        />
      ),
      { titleKey: 'review.deck.choose' },
    );
  }

  const deckHeaderAction = (
    <IconButton
      icon="bookOpen"
      labelKey="review.deck.choose"
      onPress={() => openDeckPicker()}
      testID="review.deck.open"
    />
  );
  const studyHeaderActions = (
    <View style={styles.headerActions}>
      <IconButton
        icon="progress"
        labelKey="review.mode.stats"
        onPress={() => model.setScreenMode('stats')}
        testID="review.mode.stats"
      />
      {deckHeaderAction}
    </View>
  );

  const modeAndScopeBar = (
    <View style={styles.subHeaderWrap}>
      <View style={styles.modeSegmented}>
        <Pressable
          accessibilityRole="button"
          onPress={() => model.setScreenMode('study')}
          style={[
            styles.modeTab,
            model.screenMode === 'study' && styles.modeTabActive,
          ]}
          testID="review.mode.study"
        >
          <Icon
            name="flashcard"
            size="xs"
            tone={model.screenMode === 'study' ? 'action' : 'secondary'}
          />
          <Text
            t18n="review.mode.study"
            variant="label"
            tone={model.screenMode === 'study' ? 'action' : 'secondary'}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => model.setScreenMode('stats')}
          style={[
            styles.modeTab,
            model.screenMode === 'stats' && styles.modeTabActive,
          ]}
          testID="review.mode.stats"
        >
          <Icon
            name="progress"
            size="xs"
            tone={model.screenMode === 'stats' ? 'action' : 'secondary'}
          />
          <Text
            t18n="review.mode.stats"
            variant="label"
            tone={model.screenMode === 'stats' ? 'action' : 'secondary'}
          />
        </Pressable>
      </View>

      <View style={styles.scopeChipsRow}>
        <Pressable
          accessibilityRole="button"
          onPress={model.selectAllDecks}
          style={[
            styles.scopeChip,
            model.deckScope.kind === 'all' && styles.scopeChipActive,
          ]}
          testID="review.scope.all"
        >
          <Text
            t18n="review.deck.allTab"
            variant="caption"
            tone={model.deckScope.kind === 'all' ? 'onSelected' : 'secondary'}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => openDeckPicker('material')}
          style={[
            styles.scopeChip,
            model.deckScope.kind === 'material' && styles.scopeChipActive,
          ]}
          testID="review.scope.material"
        >
          <Text
            t18n="review.deck.byMaterial"
            variant="caption"
            tone={
              model.deckScope.kind === 'material' ? 'onSelected' : 'secondary'
            }
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => openDeckPicker('topic')}
          style={[
            styles.scopeChip,
            model.deckScope.kind === 'topic' && styles.scopeChipActive,
          ]}
          testID="review.scope.topic"
        >
          <Text
            t18n="review.deck.byTopic"
            variant="caption"
            tone={model.deckScope.kind === 'topic' ? 'onSelected' : 'secondary'}
          />
        </Pressable>
      </View>
    </View>
  );

  const statsStrip = (
    <View style={styles.statsStrip}>
      <View style={styles.statColumn} testID="review.stats.learning">
        <View style={styles.statLabelRow}>
          <View style={[styles.statDot, styles.statDotLearning]} />
          <Text
            t18n="review.stats.learning"
            variant="caption"
            tone="secondary"
          />
        </View>
        <Text variant="sectionTitle">{String(model.stats.learningCount)}</Text>
      </View>
      <View style={styles.statDivider} />
      <View style={styles.statColumn} testID="review.stats.due">
        <View style={styles.statLabelRow}>
          <View style={[styles.statDot, styles.statDotDue]} />
          <Text t18n="review.stats.due" variant="caption" tone="secondary" />
        </View>
        <Text variant="sectionTitle">{String(model.stats.dueCount)}</Text>
      </View>
      <View style={styles.statDivider} />
      <View style={styles.statColumn} testID="review.stats.mastered">
        <View style={styles.statLabelRow}>
          <View style={[styles.statDot, styles.statDotMastered]} />
          <Text
            t18n="review.stats.mastered"
            variant="caption"
            tone="secondary"
          />
        </View>
        <Text variant="sectionTitle">{String(model.stats.masteredCount)}</Text>
      </View>
    </View>
  );

  if (model.loading) {
    return (
      <View style={styles.screen}>
        <Header
          title={deckTitle}
          onBack={model.goBack}
          rightAction={deckHeaderAction}
          testID="review.header"
        />
        {modeAndScopeBar}
        <ScreenWrapper safeAreaEdges={['bottom', 'left', 'right']}>
          <Loading testID="review.loading" />
        </ScreenWrapper>
      </View>
    );
  }

  if (model.loadError) {
    return (
      <View style={styles.screen}>
        <Header
          title={deckTitle}
          onBack={model.goBack}
          rightAction={deckHeaderAction}
          testID="review.header"
        />
        {modeAndScopeBar}
        <ScreenWrapper safeAreaEdges={['bottom', 'left', 'right']}>
          <ErrorState
            titleKey={reviewErrorKey(model.loadError)}
            onRetry={model.retry}
            retryTestID="review.retry"
            testID="review.loadError"
          />
        </ScreenWrapper>
      </View>
    );
  }

  if (model.screenMode === 'stats') {
    return (
      <View style={styles.screen}>
        <Header
          title={deckTitle}
          onBack={model.goBack}
          rightAction={deckHeaderAction}
          testID="review.header"
        />
        {modeAndScopeBar}
        <ScreenWrapper safeAreaEdges={['bottom', 'left', 'right']} scroll>
          <ReviewStatsPanel
            stats={model.stats}
            curvePoints={model.curvePoints}
            onStartStudy={() => model.setScreenMode('study')}
          />
        </ScreenWrapper>
      </View>
    );
  }

  if (model.total === 0) {
    return (
      <View style={styles.screen}>
        <Header
          title={deckTitle}
          onBack={model.goBack}
          rightAction={deckHeaderAction}
          testID="review.header"
        />
        {modeAndScopeBar}
        <ScreenWrapper safeAreaEdges={['bottom', 'left', 'right']} scroll>
          <Block gap="lg">
            {statsStrip}
            <EmptyState
              titleKey="review.empty"
              descriptionKey="review.emptyDescription"
              action={{
                labelKey:
                  model.deckScope.kind === 'all'
                    ? 'review.backToVocabulary'
                    : 'review.deck.all',
                onPress:
                  model.deckScope.kind === 'all'
                    ? model.goBack
                    : model.selectAllDecks,
                testID:
                  model.deckScope.kind === 'all'
                    ? 'review.empty.back'
                    : 'review.empty.allDecks',
              }}
              testID="review.empty"
            />
          </Block>
        </ScreenWrapper>
      </View>
    );
  }

  if (model.completed || !model.currentCard) {
    return (
      <View style={styles.screen}>
        <Header
          title={deckTitle}
          onBack={model.goBack}
          rightAction={deckHeaderAction}
          testID="review.header"
        />
        {modeAndScopeBar}
        <ScreenWrapper safeAreaEdges={['bottom', 'left', 'right']} scroll>
          <Block gap="lg">
            {statsStrip}
            <Card testID="review.complete">
              <Block gap="md">
                <Text
                  t18n="review.completeTitle"
                  variant="heading"
                  accessibilityRole="header"
                />
                <View style={styles.statsMetricsGrid}>
                  <View style={styles.statsMetricTile}>
                    <Text
                      t18n="review.completeCount"
                      variant="caption"
                      tone="secondary"
                    />
                    <Text variant="display" testID="review.complete.count">
                      {String(model.completedCount)}
                    </Text>
                  </View>
                  <View style={styles.statsMetricTile}>
                    <Text
                      t18n="review.sessionAccuracy"
                      variant="caption"
                      tone="secondary"
                    />
                    <Text variant="display" tone="success">
                      {`${model.sessionAccuracyPercent}%`}
                    </Text>
                  </View>
                </View>

                <View style={styles.historyRow}>
                  {reviewRatings.map(rating => (
                    <View key={rating} style={styles.historyPill}>
                      <Text
                        t18n={ratingLabels[rating]}
                        variant="caption"
                        tone={ratingTone(rating)}
                      />
                      <Text variant="label">
                        {String(model.sessionRatings[rating])}
                      </Text>
                    </View>
                  ))}
                </View>

                <Block gap="sm">
                  <Button
                    t18n="review.mode.stats"
                    variant="outline"
                    icon={<Icon name="progress" size="sm" tone="action" />}
                    onPress={() => model.setScreenMode('stats')}
                    testID="review.complete.viewStats"
                  />
                  <Button
                    t18n="review.finish"
                    onPress={model.finish}
                    testID="review.finish"
                  />
                </Block>
              </Block>
            </Card>
          </Block>
        </ScreenWrapper>
      </View>
    );
  }

  const card = model.currentCard;
  const frontVisible = !model.revealed || model.showingFront;
  const metaParts = [card.phonetic, card.partOfSpeech].filter(Boolean);
  const cardMemoryBadge =
    card.repetitions === 0 && !card.lastReviewedAt
      ? translate('review.card.new')
      : `${translate('review.card.retention')} ~${
          model.currentCardRetentionPercent
        }%`;

  return (
    <View style={styles.screen}>
      <Header
        title={deckTitle}
        onBack={model.goBack}
        rightAction={studyHeaderActions}
        testID="review.header"
      />
      <ScreenWrapper safeAreaEdges={['bottom', 'left', 'right']}>
        <View style={styles.studyContent}>
          <View style={styles.deckSummary}>
            <View style={styles.deckBar} testID="review.progress">
              <Text variant="caption" tone="secondary">
                {`${model.completedCount}/${model.total} ${translate(
                  'review.cardCount',
                )}`}
              </Text>
              <View style={styles.progressTrack}>
                <View style={styles.progressFill(progressPercent)} />
              </View>
              <Text variant="caption" tone="action">
                {`${model.stats.avgRetentionPercent}%`}
              </Text>
            </View>
            {statsStrip}
          </View>

          <View style={styles.deckStack}>
            {model.index + 1 < model.cards.length && (
              <View style={styles.deckLayer} />
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !frontVisible }}
              accessibilityLabel={translate(
                frontVisible ? 'review.flip' : 'review.flipBack',
              )}
              disabled={!frontVisible}
              onPress={model.flipCard}
              style={styles.cardPressable}
              testID="review.card"
            >
              {frontVisible ? (
                <View style={styles.cardFront}>
                  <View style={styles.cardFrontTop}>
                    <View style={styles.frontChipGroup}>
                      <View style={styles.frontChip}>
                        <Text
                          t18n={cardTypeLabels[card.type]}
                          variant="caption"
                          tone="onPrimary"
                        />
                      </View>
                      <View style={styles.frontChip}>
                        <Text variant="caption" tone="onPrimary">
                          {cardMemoryBadge}
                        </Text>
                      </View>
                    </View>
                    {model.isCurrentRequeued && (
                      <View style={styles.frontChip}>
                        <Text
                          t18n="review.card.requeue"
                          variant="caption"
                          tone="onPrimary"
                        />
                      </View>
                    )}
                  </View>

                  <View style={styles.cardFrontCenter}>
                    <Text
                      variant="display"
                      tone="onPrimary"
                      align="center"
                      testID="review.card.term"
                    >
                      {card.surfaceForm}
                    </Text>
                    {metaParts.length > 0 && (
                      <Text variant="body" tone="onPrimary" align="center">
                        {metaParts.join(' · ')}
                      </Text>
                    )}
                    {model.hintVisible && (
                      <View style={styles.hintBox} testID="review.hint.box">
                        <Text
                          t18n="review.card.hint"
                          variant="caption"
                          tone="action"
                          align="center"
                        />
                        <Text variant="bodySmall" tone="primary" align="center">
                          {model.currentHint || translate('review.card.noHint')}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.cardFrontBottom}>
                    <View style={styles.frontPrompt}>
                      <Text
                        t18n="review.prompt"
                        variant="caption"
                        tone="onPrimary"
                      />
                    </View>
                    <View style={styles.frontActionCircle}>
                      <Icon name="rotate" size="sm" tone="onPrimary" />
                    </View>
                  </View>
                </View>
              ) : (
                <View style={styles.cardBack}>
                  <View style={styles.cardBackHeader}>
                    <View style={styles.cardBackHeaderRow}>
                      <View style={styles.cardBackHeaderText}>
                        <Text
                          variant="screenTitle"
                          tone="onPrimary"
                          testID="review.card.term"
                        >
                          {card.surfaceForm}
                        </Text>
                        {metaParts.length > 0 && (
                          <Text variant="bodySmall" tone="onPrimary">
                            {metaParts.join(' · ')}
                          </Text>
                        )}
                      </View>
                      <View style={styles.frontActionCircle}>
                        <Icon name="rotate" size="sm" tone="onPrimary" />
                      </View>
                    </View>
                  </View>

                  <ScrollView
                    style={styles.cardBackScroll}
                    contentContainerStyle={styles.cardBackBody}
                    nestedScrollEnabled
                    showsVerticalScrollIndicator
                  >
                    <View style={styles.backSection}>
                      <Text
                        t18n="review.meaning"
                        variant="caption"
                        tone="secondary"
                      />
                      <Text variant="sectionTitle" testID="review.meaning">
                        {card.meaning}
                      </Text>
                    </View>

                    {card.definition ? (
                      <View style={styles.backSection}>
                        <Text
                          t18n="review.definition"
                          variant="caption"
                          tone="secondary"
                        />
                        <Text variant="body">{card.definition}</Text>
                      </View>
                    ) : null}

                    {card.example ? (
                      <View style={styles.backSection}>
                        <Text
                          t18n="review.example"
                          variant="caption"
                          tone="secondary"
                        />
                        <Text variant="body">{card.example}</Text>
                        {card.exampleTranslation ? (
                          <Text variant="bodySmall" tone="secondary">
                            {card.exampleTranslation}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}

                    {card.personalNote ? (
                      <View style={styles.backSection}>
                        <Text
                          t18n="review.note"
                          variant="caption"
                          tone="secondary"
                        />
                        <Text variant="bodySmall">{card.personalNote}</Text>
                      </View>
                    ) : null}

                    <View style={styles.ebbinghausBadge}>
                      <Text
                        t18n="review.ebbinghaus"
                        variant="caption"
                        tone="secondary"
                      />
                      <Text variant="caption" tone="secondary">
                        {`${card.repetitions} ${translate(
                          'review.interval.reps',
                        )} · ${translate('review.interval.stability')} ${
                          model.currentCardStabilityDays
                        } ${translate('review.interval.days')}`}
                      </Text>
                    </View>
                  </ScrollView>
                </View>
              )}
            </Pressable>
          </View>

          <View style={styles.dockSection}>
            {model.rateError && (
              <ErrorState
                titleKey={reviewErrorKey(model.rateError)}
                testID="review.rateError"
              />
            )}

            <Block gap="sm">
              {!model.revealed ? (
                <View style={styles.dockRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={translate('review.card.hint')}
                    onPress={model.toggleHint}
                    style={[
                      styles.dockSecondaryButton,
                      model.hintVisible && styles.dockSecondaryButtonActive,
                    ]}
                    testID="review.hint.toggle"
                  >
                    <Icon name="sparkles" size="md" tone="action" />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={translate('review.reveal')}
                    onPress={model.reveal}
                    style={styles.dockRevealButton}
                    testID="review.reveal"
                  >
                    <Icon name="eye" size="md" tone="onPrimary" />
                    <Text
                      t18n="review.reveal"
                      variant="label"
                      tone="onPrimary"
                    />
                  </Pressable>
                </View>
              ) : (
                <View style={styles.backControlsBar}>
                  <Button
                    t18n={
                      model.showingFront ? 'review.flip' : 'review.flipBack'
                    }
                    variant="outline"
                    icon={<Icon name="rotate" size="sm" tone="action" />}
                    onPress={model.flipCard}
                    testID="review.flip"
                  />
                  {model.hasRequeuedCards && (
                    <Button
                      t18n="review.finishEarly"
                      variant="ghost"
                      onPress={model.endSessionEarly}
                      testID="review.finishEarly"
                    />
                  )}
                </View>
              )}
              <View style={styles.ratingGrid}>
                {reviewRatings.map(rating => {
                  const preview = model.intervalPreviews?.[rating];
                  const intervalText = preview
                    ? formatIntervalPreview(preview)
                    : '';
                  const tone = ratingTone(rating);
                  return (
                    <Pressable
                      key={rating}
                      accessibilityRole="button"
                      accessibilityLabel={`${translate(
                        ratingLabels[rating],
                      )} ${intervalText}`.trim()}
                      accessibilityState={{
                        disabled: model.saving || !model.revealed,
                        busy: model.saving,
                      }}
                      disabled={model.saving || !model.revealed}
                      onPress={() => model.rate(rating)}
                      style={[
                        styles.ratingButton,
                        ratingButtonVariantStyle(rating),
                        (model.saving || !model.revealed) &&
                          styles.ratingButtonDisabled,
                      ]}
                      testID={`review.rating.${rating}`}
                    >
                      <Text
                        t18n={ratingLabels[rating]}
                        variant="label"
                        tone={tone}
                      />
                      {intervalText ? (
                        <Text variant="caption" tone={tone}>
                          {intervalText}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </Block>
          </View>
        </View>
      </ScreenWrapper>
    </View>
  );
}
