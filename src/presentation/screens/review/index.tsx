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
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { reviewErrorKey } from '@/presentation/utils/review-error';

import { DeckPickerPopup } from './components/deck-picker-popup';
import { ReviewStatsPanel } from './components/review-stats-panel';
import { StudySetup } from './components/study-setup';
import { reviewMotion, useReviewViewModel } from './hook';
import { styles } from './styles';

type ReviewRoute = StaticScreenProps<
  | {
      materialId?: string;
      tag?: string;
      vocabularyId?: string;
      senseId?: string;
      deckId?: string;
    }
  | undefined
>;

const ratingLabels = {
  again: 'review.rating.again',
  hard: 'review.rating.hard',
  good: 'review.rating.good',
  easy: 'review.rating.easy',
} satisfies Record<ReviewRating, TranslationKey>;

const ratingPressedStyles = {
  again: styles.ratingButtonAgain,
  hard: styles.ratingButtonHard,
  good: styles.ratingButtonGood,
  easy: styles.ratingButtonEasy,
};

const ratingAccentStyles = {
  again: styles.ratingAccentAgain,
  hard: styles.ratingAccentHard,
  good: styles.ratingAccentGood,
  easy: styles.ratingAccentEasy,
};

const ratingTones = {
  again: 'error',
  hard: 'warning',
  good: 'action',
  easy: 'success',
} as const;

export function ReviewScreen({ route }: ReviewRoute) {
  const { materialId, tag, vocabularyId, senseId, deckId } = route.params ?? {};
  const model = useReviewViewModel(
    materialId,
    tag,
    vocabularyId,
    senseId,
    deckId,
  );
  const navigation = useNavigation();
  const { showPopup } = useOverlays();
  const { width } = useWindowDimensions();
  const [showOptions, setShowOptions] = useState(false);
  const { state, attempt, config, preview, saving } = model;
  const inSession = state !== null && state.session.status !== 'ended';
  const card = attempt?.card;
  const hasRemainingOrWaiting =
    inSession && (Boolean(card) || Boolean(state.waitingUntil));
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
      { titleKey: 'review.deck.choose', height: '80%', scroll: false },
    );
  }

  function confirmLeave(exit: () => void) {
    if (!inSession || !state) {
      exit();
      return;
    }
    if (!hasRemainingOrWaiting) {
      model.finishAndExit(exit);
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

  usePreventRemove(hasRemainingOrWaiting, ({ data }) => {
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
          contentContainerStyle={styles.deckPopupContent}
          automaticallyAdjustsScrollIndicatorInsets={false}
          data={preview.entries}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              style={styles.deckItemButton}
              testID="review.reader.word"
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
      { titleKey: 'review.study.viewWords', scroll: false },
    );
  }

  const header = (
    <Header
      title={title}
      onBack={
        inSession && !hasRemainingOrWaiting
          ? () => model.finishAndExit()
          : model.goBack
      }
      testID="review.header"
      rightAction={
        hasRemainingOrWaiting ? (
          <IconButton
            icon="more"
            labelKey="review.study.leave"
            onPress={model.goBack}
            disabled={saving}
          />
        ) : !inSession ? (
          <View style={styles.headerActions}>
            <IconButton
              icon="progress"
              labelKey="review.mode.stats"
              onPress={() => model.setStatsVisible(!model.statsVisible)}
            />
            {!materialId && !vocabularyId && !deckId && !state && (
              <IconButton
                icon="bookOpen"
                labelKey="review.deck.choose"
                onPress={openDecks}
                testID="review.deck.open"
              />
            )}
          </View>
        ) : undefined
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
            <StudySetup
              config={config}
              preview={preview}
              decks={model.decks}
              unfinished={model.unfinished}
              loading={model.loading}
              saving={saving}
              showOptions={showOptions}
              hasRouteScope={Boolean(materialId || vocabularyId || deckId)}
              onChangeConfig={model.changeConfig}
              onStart={model.start}
              onStartPractice={model.startPractice}
              onResume={model.resume}
              onConfirmEnd={confirmEnd}
              onToggleOptions={() => setShowOptions(value => !value)}
              onOpenWordList={openWordList}
              onOpenVocabulary={() =>
                navigation.navigate('Tabs', { screen: 'Vocabulary' })
              }
              onSelectScope={model.selectScope}
            />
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
    const waiting = inSession && Boolean(state.waitingUntil);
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
                    waiting ? 'review.study.waiting' : 'review.study.result'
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
                {waiting ? (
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
                    <Button
                      t18n="review.study.pause"
                      variant="ghost"
                      disabled={saving}
                      onPress={model.goBack}
                    />
                  </>
                ) : (
                  <>
                    <Button
                      t18n="review.finish"
                      loading={saving}
                      onPress={() => model.finishAndExit()}
                      testID="review.finish"
                    />
                    {state.forgotten > 0 && (
                      <Button
                        t18n="review.study.forgotten"
                        variant="outline"
                        loading={saving}
                        onPress={model.practiceForgotten}
                      />
                    )}
                    {inSession && state.undoAvailable && (
                      <Button
                        t18n="review.study.undo"
                        variant="ghost"
                        disabled={saving}
                        onPress={() => model.undo(width)}
                        testID="review.undo"
                      />
                    )}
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
  const frontRotation = model.angle.interpolate({
    inputRange: [0, 180],
    outputRange: ['0deg', '180deg'],
  });
  const backRotation = model.angle.interpolate({
    inputRange: [0, 180],
    outputRange: ['-180deg', '0deg'],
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
          <View
            style={styles.deckBar}
            testID="review.progress"
            accessible
            accessibilityRole="progressbar"
            accessibilityValue={{
              min: 0,
              max: state.totals,
              now: state.reviewed,
            }}
          >
            <Text variant="caption" accessibilityLiveRegion="polite">
              {state.reviewed +
                '/' +
                state.totals +
                ' ' +
                translate('review.cardCount')}
            </Text>
            <View style={styles.progressTrack}>
              <Animated.View
                style={[styles.progressFill, { width: progressWidth }]}
                testID="review.progress.fill"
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
              <Animated.View
                style={[
                  styles.deckLayer,
                  {
                    transform: [
                      { translateY: model.deckLift },
                      { scale: model.deckScale },
                    ],
                  },
                ]}
              />
            )}
            <Animated.View
              style={[
                styles.motionCard,
                {
                  opacity: model.fade,
                  transform: [
                    { translateX: model.slide },
                    { translateY: model.lift },
                    { scale: model.scale },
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
                {(model.showingFront || model.turning) && (
                  <Animated.View
                    style={[
                      styles.cardFace,
                      {
                        transform: [
                          { perspective: reviewMotion.perspective },
                          { rotateY: frontRotation },
                        ],
                      },
                    ]}
                    accessibilityElementsHidden={!model.showingFront}
                    importantForAccessibility={
                      model.showingFront ? 'auto' : 'no-hide-descendants'
                    }
                    pointerEvents={model.showingFront ? 'auto' : 'none'}
                  >
                    <ScrollView
                      style={styles.cardFrontViewport}
                      contentContainerStyle={styles.cardFront}
                      automaticallyAdjustsScrollIndicatorInsets={false}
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
                  </Animated.View>
                )}
                {(!model.showingFront || model.turning) && (
                  <Animated.View
                    style={[
                      styles.cardFace,
                      styles.cardBack,
                      {
                        transform: [
                          { perspective: reviewMotion.perspective },
                          { rotateY: backRotation },
                        ],
                      },
                    ]}
                    accessibilityElementsHidden={model.showingFront}
                    importantForAccessibility={
                      model.showingFront ? 'no-hide-descendants' : 'auto'
                    }
                    pointerEvents={model.showingFront ? 'none' : 'auto'}
                  >
                    <ScrollView
                      contentContainerStyle={styles.cardBackBody}
                      automaticallyAdjustsScrollIndicatorInsets={false}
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
                  </Animated.View>
                )}
              </Pressable>
            </Animated.View>
          </View>
          <View style={styles.dockSection}>
            <View style={styles.utilityBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={translate('review.study.undo')}
                accessibilityState={{
                  disabled: saving || !state.undoAvailable,
                }}
                disabled={saving || !state.undoAvailable}
                onPress={() => model.undo(width)}
                style={({ pressed }) => [
                  styles.utilitySideButton(
                    false,
                    saving || !state.undoAvailable,
                  ),
                  !(saving || !state.undoAvailable) &&
                    pressed &&
                    styles.utilityPressed,
                ]}
                testID="review.undo"
              >
                <Icon
                  name="restore"
                  size="sm"
                  tone={saving || !state.undoAvailable ? 'muted' : 'secondary'}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={translate(
                  model.showingFront ? 'review.reveal' : 'review.flipBack',
                )}
                accessibilityState={{ disabled: saving }}
                disabled={saving}
                onPress={model.flip}
                style={({ pressed }) => [
                  styles.utilityFlipButton(model.showingFront, saving),
                  !saving && pressed && styles.utilityPressed,
                ]}
                testID={model.showingFront ? 'review.reveal' : 'review.flip'}
              >
                <Icon
                  name="rotate"
                  size="sm"
                  tone={
                    saving
                      ? 'muted'
                      : model.showingFront
                      ? 'onPrimary'
                      : 'primary'
                  }
                />
                <Text
                  t18n={
                    model.showingFront ? 'review.reveal' : 'review.flipBack'
                  }
                  variant="label"
                  tone={
                    saving
                      ? 'disabled'
                      : model.showingFront
                      ? 'onPrimary'
                      : 'primary'
                  }
                />
              </Pressable>
              {model.showingFront ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={translate('review.card.hint')}
                  accessibilityState={{
                    disabled: saving,
                    selected: model.hint,
                  }}
                  disabled={saving}
                  onPress={() => model.setHint(!model.hint)}
                  style={({ pressed }) => [
                    styles.utilitySideButton(model.hint, saving),
                    !saving && pressed && styles.utilityPressed,
                  ]}
                  testID="review.hint.toggle"
                >
                  <Icon
                    name="eye"
                    size="sm"
                    tone={
                      saving ? 'muted' : model.hint ? 'onSelected' : 'secondary'
                    }
                  />
                </Pressable>
              ) : (
                <View style={styles.utilitySideSpacer} />
              )}
            </View>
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
                      !canRate && styles.ratingButtonDisabled,
                      canRate && pressed && ratingPressedStyles[rating],
                      canRate && pressed && styles.ratingPressed,
                    ]}
                    testID={'review.rating.' + rating}
                  >
                    {canRate && <View style={ratingAccentStyles[rating]} />}
                    <View style={styles.ratingButtonContent}>
                      <Text
                        t18n={ratingLabels[rating]}
                        variant="label"
                        tone={canRate ? ratingTones[rating] : 'disabled'}
                      />
                      {!!time && (
                        <Text
                          variant="caption"
                          tone={canRate ? 'secondary' : 'disabled'}
                          numberOfLines={1}
                        >
                          {time}
                        </Text>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </ScreenWrapper>
    </>
  );
}
