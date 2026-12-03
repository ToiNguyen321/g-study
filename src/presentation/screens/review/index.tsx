import { useState } from 'react';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import type { StaticScreenProps } from '@react-navigation/native';
import {
  Animated,
  FlatList,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';

import { reviewRatings } from '@/domain/entities/review/review';
import type { ReviewRating } from '@/domain/entities/review/review';
import { studyFilters } from '@/domain/entities/review/study';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { IconButton } from '@/presentation/components/icon-button';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { reviewErrorKey } from '@/presentation/utils/review-error';

import { DeckPickerPopup } from './components/deck-picker-popup';
import { ReviewStatsPanel } from './components/review-stats-panel';
import { reviewMotion, useReviewViewModel } from './hook';
import { styles } from './styles';

type ReviewRoute = StaticScreenProps<
  | {
      materialId?: string;
      tag?: string;
      vocabularyId?: string;
      senseId?: string;
    }
  | undefined
>;

const ratingLabels = {
  again: 'review.rating.again',
  hard: 'review.rating.hard',
  good: 'review.rating.good',
  easy: 'review.rating.easy',
} satisfies Record<ReviewRating, TranslationKey>;

const ratingStyles = {
  again: styles.ratingButtonAgain,
  hard: styles.ratingButtonHard,
  good: styles.ratingButtonGood,
  easy: styles.ratingButtonEasy,
};

export function ReviewScreen({ route }: ReviewRoute) {
  const { materialId, tag, vocabularyId, senseId } = route.params ?? {};
  const model = useReviewViewModel(materialId, tag, vocabularyId, senseId);
  const navigation = useNavigation();
  const { showPopup } = useOverlays();
  const { width } = useWindowDimensions();
  const [showOptions, setShowOptions] = useState(false);
  const { state, attempt, config, preview, saving } = model;
  const inSession = state !== null && state.session.status !== 'ended';
  const card = attempt?.card;
  const title =
    model.title ??
    translate(vocabularyId ? 'review.study.singleWord' : 'review.deck.all');

  function openDecks() {
    showPopup(
      ({ dismiss }) => (
        <DeckPickerPopup
          decks={model.decks}
          currentScope={model.deckScope}
          initialTab={model.deckScope.kind}
          onSelectAll={() => {
            model.selectScope({ kind: 'all' });
            dismiss();
          }}
          onSelectMaterial={id => {
            model.selectScope({ kind: 'material', materialId: id });
            dismiss();
          }}
          onSelectTopic={value => {
            model.selectScope({ kind: 'topic', tag: value });
            dismiss();
          }}
        />
      ),
      { titleKey: 'review.deck.choose' },
    );
  }

  function confirmLeave(exit: () => void) {
    if (!inSession || !state) {
      exit();
      return;
    }
    if (saving) return;
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Button t18n="review.study.continue" onPress={dismiss} />
          <Button
            t18n="review.study.pause"
            variant="outline"
            onPress={() => {
              dismiss();
              model.pauseAndExit(exit);
            }}
          />
          <Button
            t18n="review.finishEarly"
            variant="ghost"
            onPress={() => {
              dismiss();
              model.end(state.session.id);
            }}
          />
        </Block>
      ),
      { titleKey: 'review.study.leave' },
    );
  }

  usePreventRemove(inSession, ({ data }) => {
    confirmLeave(() => navigation.dispatch(data.action));
  });

  function confirmEnd(id: string) {
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Text t18n="review.study.endConfirm" />
          <Button
            t18n="review.finishEarly"
            variant="destructive"
            onPress={() => {
              dismiss();
              model.end(id, false);
            }}
          />
        </Block>
      ),
      { titleKey: 'review.finishEarly' },
    );
  }

  function openWordList() {
    if (!preview?.entries.length) return;
    showPopup(
      ({ dismiss }) => (
        <FlatList
          style={styles.deckPopupList}
          data={preview.entries}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              style={styles.deckItemButton}
              onPress={() => {
                dismiss();
                navigation.navigate('WordDetail', {
                  vocabularyId: item.vocabularyId,
                });
              }}
            >
              <View style={styles.deckItemTitleWrap}>
                <Text variant="label">{item.term}</Text>
                {item.meaning ? (
                  <Text tone="secondary">{item.meaning}</Text>
                ) : (
                  <Text t18n="vocabulary.noMeaning" tone="secondary" />
                )}
              </View>
            </Pressable>
          )}
        />
      ),
      { titleKey: 'review.study.viewWords' },
    );
  }

  const header = (
    <Header
      title={title}
      onBack={model.goBack}
      testID="review.header"
      rightAction={
        inSession ? (
          <IconButton
            icon="more"
            labelKey="review.study.leave"
            onPress={model.goBack}
            disabled={saving}
          />
        ) : (
          <View style={styles.headerActions}>
            <IconButton
              icon="progress"
              labelKey="review.mode.stats"
              onPress={() => model.setStatsVisible(!model.statsVisible)}
            />
            {!materialId && !vocabularyId && !state && (
              <IconButton
                icon="bookOpen"
                labelKey="review.deck.choose"
                onPress={openDecks}
                testID="review.deck.open"
              />
            )}
          </View>
        )
      }
    />
  );
  const error = model.error && (
    <View>
      <Text
        t18n={reviewErrorKey(model.error)}
        accessibilityRole="alert"
        tone="error"
        testID="review.rateError"
      />
      {state &&
        inSession &&
        (model.error.code === 'conflict' ||
          model.error.code === 'notFound') && (
          <Button
            t18n="common.retry"
            variant="ghost"
            disabled={saving}
            onPress={() => model.resume(state.session.id)}
          />
        )}
      {!card && (
        <Button t18n="common.retry" variant="ghost" onPress={model.retry} />
      )}
    </View>
  );
  const available = preview?.eligible ?? 0;
  const mode = state?.session.mode ?? config.mode;

  if (model.statsVisible && model.stats) {
    return (
      <>
        {header}
        <ScreenWrapper scroll safeAreaEdges={['bottom', 'left', 'right']}>
          <ReviewStatsPanel
            stats={model.stats}
            curvePoints={model.curvePoints}
            onStartStudy={() => model.setStatsVisible(false)}
          />
        </ScreenWrapper>
      </>
    );
  }

  if (!state) {
    return (
      <>
        {header}
        <ScreenWrapper scroll safeAreaEdges={['bottom', 'left', 'right']}>
          <Block gap="md">
            {error}
            {model.loading && <Loading testID="review.loading" />}
            {model.unfinished && (
              <Card>
                <Block gap="xs">
                  <Text t18n="review.study.unfinished" variant="cardTitle" />
                  <Text>
                    {model.unfinished.reviewed +
                      '/' +
                      model.unfinished.totals +
                      ' ' +
                      translate('review.cardCount')}
                  </Text>
                  {((!materialId && !vocabularyId) ||
                    (materialId &&
                      model.unfinished.session.materialId === materialId) ||
                    (vocabularyId &&
                      model.unfinished.session.vocabularyId === vocabularyId &&
                      model.unfinished.session.senseId === senseId)) && (
                    <Button
                      t18n="review.study.continue"
                      onPress={() => model.resume(model.unfinished!.session.id)}
                      loading={saving}
                      testID="review.resume"
                    />
                  )}
                  <Button
                    t18n="review.finishEarly"
                    variant="ghost"
                    disabled={saving}
                    onPress={() => confirmEnd(model.unfinished!.session.id)}
                  />
                </Block>
              </Card>
            )}
            <Card>
              <Block gap="sm">
                <Text t18n="review.study.setup" variant="sectionTitle" />
                <Text
                  tone="secondary"
                  t18n={
                    config.mode === 'practice'
                      ? 'review.study.practice'
                      : 'review.study.scheduled'
                  }
                />
                <Button
                  t18n="review.study.start"
                  loading={saving}
                  disabled={!available || !!model.unfinished || model.loading}
                  onPress={model.start}
                  testID="review.start"
                />
                <Button
                  t18n="review.study.options"
                  variant="ghost"
                  selected={showOptions}
                  onPress={() => setShowOptions(value => !value)}
                  testID="review.setup.options"
                />
                {showOptions && (
                  <>
                    <View style={styles.setupOptions}>
                      {(['scheduled', 'practice'] as const).map(option => (
                        <Button
                          key={option}
                          t18n={('review.study.' + option) as TranslationKey}
                          selected={config.mode === option}
                          variant={
                            config.mode === option ? 'secondary' : 'outline'
                          }
                          onPress={() =>
                            model.changeConfig({
                              ...config,
                              mode: option,
                              filter:
                                option === 'practice' ? 'all' : 'due_and_new',
                            })
                          }
                          testID={'review.mode.' + option}
                        />
                      ))}
                    </View>
                    {config.mode === 'scheduled' && (
                      <Text
                        t18n="review.study.legacy"
                        variant="caption"
                        tone="secondary"
                      />
                    )}
                    <View style={styles.setupOptions}>
                      {(
                        ['targetToExplanation', 'explanationToTarget'] as const
                      ).map(direction => (
                        <Button
                          key={direction}
                          t18n={
                            direction === 'targetToExplanation'
                              ? 'review.study.recognition'
                              : 'review.study.production'
                          }
                          selected={config.direction === direction}
                          variant={
                            config.direction === direction
                              ? 'secondary'
                              : 'outline'
                          }
                          onPress={() =>
                            model.changeConfig({ ...config, direction })
                          }
                          testID={'review.direction.' + direction}
                        />
                      ))}
                      {(['quick', 'verified'] as const).map(reveal => (
                        <Button
                          key={reveal}
                          t18n={('review.study.' + reveal) as TranslationKey}
                          selected={config.reveal === reveal}
                          variant={
                            config.reveal === reveal ? 'secondary' : 'outline'
                          }
                          onPress={() =>
                            model.changeConfig({ ...config, reveal })
                          }
                          testID={'review.revealPolicy.' + reveal}
                        />
                      ))}
                    </View>
                    <Text t18n="review.study.filter" variant="label" />
                    <View style={styles.setupOptions}>
                      {studyFilters
                        .filter(
                          filter =>
                            config.mode === 'practice' || filter !== 'all',
                        )
                        .map(filter => (
                          <Button
                            key={filter}
                            t18n={
                              ('review.study.filter.' +
                                filter) as TranslationKey
                            }
                            selected={config.filter === filter}
                            variant={
                              config.filter === filter ? 'secondary' : 'outline'
                            }
                            onPress={() =>
                              model.changeConfig({ ...config, filter })
                            }
                          />
                        ))}
                    </View>
                    {config.mode === 'practice' && (
                      <Button
                        t18n="review.study.shuffle"
                        variant={config.shuffle ? 'secondary' : 'outline'}
                        selected={config.shuffle}
                        onPress={() =>
                          model.changeConfig({
                            ...config,
                            shuffle: !config.shuffle,
                          })
                        }
                      />
                    )}
                    <Text t18n="review.study.limit" variant="label" />
                    <View style={styles.setupOptions}>
                      {[5, 10, 20, null].map(limit => (
                        <Button
                          key={limit ?? 'all'}
                          text={
                            limit === null
                              ? translate('review.study.unlimited')
                              : String(limit)
                          }
                          selected={config.limit === limit}
                          variant={
                            config.limit === limit ? 'secondary' : 'outline'
                          }
                          onPress={() =>
                            model.changeConfig({ ...config, limit })
                          }
                        />
                      ))}
                    </View>
                  </>
                )}
                {!showOptions && config.mode === 'scheduled' && (
                  <Text
                    t18n="review.study.legacy"
                    variant="caption"
                    tone="secondary"
                  />
                )}
                {preview && (
                  <Block gap="xs">
                    <Text
                      accessibilityLiveRegion="polite"
                      testID="review.eligible"
                    >
                      {available + ' ' + translate('review.study.eligible')}
                    </Text>
                    {config.materialId && (
                      <Text tone="secondary">
                        {preview.words +
                          ' ' +
                          translate('review.study.words') +
                          ' · ' +
                          preview.senses +
                          ' ' +
                          translate('review.study.senses')}
                      </Text>
                    )}
                    {preview.entries.length > 0 && (
                      <Button
                        t18n="review.study.viewWords"
                        variant="ghost"
                        onPress={openWordList}
                        testID="review.reader.words"
                      />
                    )}
                    {preview.missing > 0 && (
                      <>
                        <Text tone="secondary">
                          {preview.missing +
                            ' ' +
                            translate('review.study.missing')}
                        </Text>
                        <Button
                          t18n="review.backToVocabulary"
                          variant="ghost"
                          onPress={() =>
                            navigation.navigate('Tabs', {
                              screen: 'Vocabulary',
                            })
                          }
                        />
                      </>
                    )}
                    {config.mode === 'scheduled' && (
                      <Text variant="caption" tone="secondary">
                        {translate('review.study.budget') +
                          ' ' +
                          preview.budget}
                      </Text>
                    )}
                  </Block>
                )}
              </Block>
            </Card>
          </Block>
        </ScreenWrapper>
      </>
    );
  }

  if (state.session.status === 'ended' || !card) {
    const attempts = Object.values(state.ratings).reduce(
      (sum, count) => sum + count,
      0,
    );
    return (
      <>
        {header}
        <ScreenWrapper scroll safeAreaEdges={['bottom', 'left', 'right']}>
          <Block gap="md">
            {error}
            <Card testID="review.complete">
              <Block gap="md">
                <Text
                  t18n={
                    state.session.status === 'ended'
                      ? 'review.study.result'
                      : state.waitingUntil
                      ? 'review.study.waiting'
                      : 'review.study.wrapUp'
                  }
                  variant="sectionTitle"
                  accessibilityRole="header"
                />
                <Text
                  t18n={
                    mode === 'practice'
                      ? 'review.study.practice'
                      : 'review.study.scheduled'
                  }
                  tone="secondary"
                />
                <Text testID="review.complete.count">
                  {state.reviewed +
                    '/' +
                    state.totals +
                    ' ' +
                    translate('review.cardCount')}
                </Text>
                <Text>
                  {attempts +
                    ' ' +
                    translate('review.study.attempts') +
                    ' · ' +
                    state.skipped +
                    ' ' +
                    translate('review.study.skipped')}
                </Text>
                {state.waitingUntil && (
                  <Text>
                    {state.waitingCount +
                      ' · ' +
                      new Date(state.waitingUntil).toLocaleTimeString()}
                  </Text>
                )}
                <View style={styles.historyRow}>
                  {reviewRatings.map(rating => (
                    <View key={rating} style={styles.historyPill}>
                      <Text t18n={ratingLabels[rating]} variant="caption" />
                      <Text>{state.ratings[rating]}</Text>
                    </View>
                  ))}
                </View>
                {inSession ? (
                  <>
                    <Button
                      t18n="review.study.result"
                      onPress={() => model.end(state.session.id)}
                      loading={saving}
                      testID="review.showResult"
                    />
                    <Button
                      t18n="review.study.undo"
                      variant="outline"
                      disabled={saving || !state.undoAvailable}
                      onPress={() => model.undo(width)}
                      testID="review.undo"
                    />
                    {state.waitingUntil && (
                      <Button
                        t18n="review.study.pause"
                        variant="ghost"
                        disabled={saving}
                        onPress={model.goBack}
                      />
                    )}
                  </>
                ) : (
                  <>
                    {state.forgotten > 0 && (
                      <Button
                        t18n="review.study.forgotten"
                        variant="outline"
                        loading={saving}
                        onPress={model.practiceForgotten}
                      />
                    )}
                    <Button
                      t18n="review.finish"
                      onPress={model.goBack}
                      testID="review.finish"
                    />
                  </>
                )}
              </Block>
            </Card>
          </Block>
        </ScreenWrapper>
      </>
    );
  }

  const production = card.direction === 'explanationToTarget';
  const prompt = production ? card.meaning : card.surfaceForm;
  const answer = production ? card.surfaceForm : card.meaning;
  const canRate =
    !saving && (state.session.reveal === 'quick' || model.revealed);
  const progressWidth = model.progress.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
    extrapolate: 'clamp',
  });
  const rotateY = model.angle.interpolate({
    inputRange: [-90, 0, 90],
    outputRange: ['-90deg', '0deg', '90deg'],
  });
  const rotateZ = model.slide.interpolate({
    inputRange: [-width, 0, width],
    outputRange: [
      '-' + reviewMotion.tilt + 'deg',
      '0deg',
      reviewMotion.tilt + 'deg',
    ],
    extrapolate: 'clamp',
  });

  return (
    <>
      {header}
      <ScreenWrapper safeAreaEdges={['bottom', 'left', 'right']}>
        <View style={styles.studyContent}>
          {error}
          <Text
            t18n={
              mode === 'practice'
                ? 'review.study.practice'
                : 'review.study.scheduled'
            }
            variant="label"
          />
          <View style={styles.deckBar} testID="review.progress">
            <Text variant="caption" accessibilityLiveRegion="polite">
              {state.reviewed +
                '/' +
                state.totals +
                ' ' +
                translate('review.cardCount')}
            </Text>
            <View style={styles.progressTrack}>
              <Animated.View
                style={[styles.progressFill(100), { width: progressWidth }]}
              />
            </View>
            {state.waitingCount > 0 && (
              <Text variant="caption">
                {state.waitingCount + ' ' + translate('review.study.waiting')}
              </Text>
            )}
          </View>
          <View style={styles.deckStack}>
            {state.reviewed + state.skipped + 1 < state.totals && (
              <View style={styles.deckLayer} />
            )}
            <Animated.View
              style={[
                styles.motionCard,
                {
                  opacity: model.fade,
                  transform: [
                    { perspective: reviewMotion.perspective },
                    { translateX: model.slide },
                    { scale: model.scale },
                    { rotateY },
                    { rotateZ },
                  ],
                },
              ]}
            >
              <Pressable
                accessible={model.showingFront}
                accessibilityRole="button"
                accessibilityLabel={
                  model.showingFront
                    ? prompt + ' · ' + translate('review.flip')
                    : undefined
                }
                accessibilityState={{ disabled: saving }}
                disabled={saving}
                onPress={model.flip}
                style={styles.cardPressable}
                testID="review.card"
              >
                {model.showingFront ? (
                  <ScrollView
                    contentContainerStyle={styles.cardFront}
                    keyboardShouldPersistTaps="handled"
                  >
                    <Text
                      t18n={
                        production
                          ? 'review.study.production'
                          : 'review.study.recognition'
                      }
                      tone="onPrimary"
                      variant="caption"
                    />
                    <View style={styles.cardFrontCenter}>
                      <Text
                        variant="display"
                        tone="onPrimary"
                        align="center"
                        testID="review.card.term"
                      >
                        {prompt}
                      </Text>
                      {!production && card.phonetic && (
                        <Text tone="onPrimary">{card.phonetic}</Text>
                      )}
                      {model.hint && (
                        <View style={styles.hintBox}>
                          <Text align="center">{model.currentHint}</Text>
                        </View>
                      )}
                    </View>
                    <Text
                      t18n="review.flip"
                      tone="onPrimary"
                      variant="caption"
                    />
                  </ScrollView>
                ) : (
                  <View style={styles.cardBack}>
                    <ScrollView
                      contentContainerStyle={styles.cardBackBody}
                      keyboardShouldPersistTaps="handled"
                    >
                      <Text variant="caption" tone="secondary">
                        {prompt}
                      </Text>
                      <Text variant="sectionTitle" testID="review.meaning">
                        {answer}
                      </Text>
                      {card.phonetic && (
                        <Text tone="secondary">{card.phonetic}</Text>
                      )}
                      {attempt?.context ?? card.example ? (
                        <Block gap="xs">
                          <Text variant="label" t18n="review.example" />
                          <Text>{attempt?.context ?? card.example}</Text>
                          {!attempt?.context && card.exampleTranslation && (
                            <Text tone="secondary">
                              {card.exampleTranslation}
                            </Text>
                          )}
                        </Block>
                      ) : null}
                      {card.definition && <Text>{card.definition}</Text>}
                      {card.personalNote && (
                        <Text tone="secondary">{card.personalNote}</Text>
                      )}
                    </ScrollView>
                  </View>
                )}
              </Pressable>
            </Animated.View>
          </View>
          <Block gap="xs">
            <View style={styles.ratingGrid}>
              {reviewRatings.map(rating => {
                const interval = model.intervalPreviews?.[rating];
                const time = interval
                  ? String(interval.count) +
                    ' ' +
                    translate(
                      interval.unit === 'minutes'
                        ? 'review.interval.minutes'
                        : 'review.interval.days',
                    )
                  : '';
                return (
                  <Pressable
                    key={rating}
                    accessibilityRole="button"
                    accessibilityLabel={(
                      translate(ratingLabels[rating]) +
                      ' ' +
                      time
                    ).trim()}
                    accessibilityState={{ disabled: !canRate, busy: saving }}
                    disabled={!canRate}
                    onPress={() => model.rate(rating, width)}
                    style={({ pressed }) => [
                      styles.ratingButton,
                      ratingStyles[rating],
                      !canRate && styles.ratingButtonDisabled,
                      pressed && styles.ratingPressed,
                    ]}
                    testID={'review.rating.' + rating}
                  >
                    <Text t18n={ratingLabels[rating]} variant="label" />
                    {!!time && (
                      <Text variant="caption" tone="secondary">
                        {time}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.setupOptions}>
              <Button
                t18n="review.study.undo"
                variant="ghost"
                disabled={saving || !state.undoAvailable}
                onPress={() => model.undo(width)}
                testID="review.undo"
              />
              {model.showingFront && (
                <Button
                  t18n="review.card.hint"
                  variant="ghost"
                  disabled={saving}
                  onPress={() => model.setHint(!model.hint)}
                  testID="review.hint.toggle"
                />
              )}
              <Button
                t18n={model.showingFront ? 'review.reveal' : 'review.flipBack'}
                variant="outline"
                disabled={saving}
                onPress={model.flip}
                testID={model.showingFront ? 'review.reveal' : 'review.flip'}
              />
            </View>
          </Block>
        </View>
      </ScreenWrapper>
    </>
  );
}
