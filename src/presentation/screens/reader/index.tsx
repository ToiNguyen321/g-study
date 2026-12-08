import {
  TranslationAttribution,
  TranslationReferenceHeading,
} from '@/presentation/features/offline-translation/attribution';
import { useStudyInteraction } from '@/presentation/features/analytics/use-study-tracking';
import { CatalogReaderFooter } from '@/presentation/features/learning/reader-footer';
import { ReaderSuggestionsButton } from '@/presentation/features/learning/reader-suggestions';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { AccessibilityInfo, FlatList, Pressable, View } from 'react-native';
import type { StaticScreenProps } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useUnistyles } from 'react-native-unistyles';
import type { SampleAudioProvider } from '@/domain/entities/audio/sample-audio';

import {
  highlightColors,
  readingLineSpacings,
} from '@/domain/entities/reader/reader';
import type {
  Annotation,
  ReaderSegment,
} from '@/domain/entities/reader/reader';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { SampleAudioPlayer } from '@/presentation/components/sample-audio-player';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { ThemedSafeAreaView } from '@/presentation/components/themed-safe-area-view';
import { vocabularyStatusLabels } from '@/presentation/components/vocabulary-editor/labels';

import { ReaderAudioOptions } from './components/audio-options';
import { ReaderArticleAudio } from './components/article-audio';
import { ReaderSentenceActions } from './components/sentence-actions';
import { ReaderSampleGuide } from './components/sample-guide';
import { ReaderSentenceHighlight } from './components/sentence-highlight';
import { SentenceText } from './components/sentence-text';
import { visibleVocabularyGlosses } from './components/sentence-text/runs';
import { readerErrorKey } from './error-key';
import { useReaderViewModel } from './hook';
import type { ReaderSource, ReaderTranslationMode } from './hook';
import { styles } from './styles';
import { useSentenceScroll } from './use-sentence-scroll';

type ReaderRoute = StaticScreenProps<{
  materialId: string;
  source?: ReaderSource;
  versionUpdatedNotice?: boolean;
  sampleHint?: boolean;
}>;

const highlightColorKeys = {
  yellow: 'reader.annotation.color.yellow',
  green: 'reader.annotation.color.green',
  blue: 'reader.annotation.color.blue',
  pink: 'reader.annotation.color.pink',
  purple: 'reader.annotation.color.purple',
} as const satisfies Record<(typeof highlightColors)[number], TranslationKey>;

const readingModes = [
  { mode: 'manual', label: 'reader.originalMode', id: 'original' },
  { mode: 'current', label: 'reader.mode.current', id: 'current' },
  { mode: 'notes', label: 'reader.mode.notes', id: 'notes' },
  { mode: 'all', label: 'reader.bilingualMode', id: 'bilingual' },
] as const satisfies readonly {
  mode: ReaderTranslationMode;
  label: TranslationKey;
  id: string;
}[];

export function ReaderScreen({ route }: ReaderRoute) {
  const navigation = useNavigation();
  const materialId = route.params?.materialId ?? '';
  const source = route.params?.source;
  const versionUpdatedNotice = route.params?.versionUpdatedNotice;
  return (
    <ReaderContent
      key={`${materialId}:${source?.segmentId ?? ''}:${
        source?.contentVersion ?? ''
      }`}
      source={source}
      materialId={materialId}
      versionUpdatedNotice={versionUpdatedNotice}
      sampleHint={route.params?.sampleHint}
      goBack={navigation.goBack}
      openRecording={segmentId =>
        navigation.navigate('Recording', { materialId, segmentId })
      }
      openListening={segmentId =>
        navigation.navigate('Listening', { materialId, segmentId })
      }
      openPractice={segmentId =>
        navigation.navigate('Translation', { materialId, segmentId })
      }
      openReview={() => navigation.navigate('Review', { materialId })}
      openOfflineAudio={() =>
        navigation.navigate('OfflineLessonAudio', { materialId })
      }
      openOfflineModels={() =>
        navigation.navigate('OfflineVoice', { section: 'models' })
      }
    />
  );
}

function ReaderContent({
  materialId,
  source,
  versionUpdatedNotice,
  sampleHint,
  goBack,
  openPractice,
  openListening,
  openRecording,
  openReview,
  openOfflineAudio,
  openOfflineModels,
}: {
  materialId: string;
  source?: ReaderSource;
  versionUpdatedNotice?: boolean;
  sampleHint?: boolean;
  goBack: () => void;
  openPractice: (segmentId: string) => void;
  openListening: (segmentId: string) => void;
  openRecording: (segmentId: string) => void;
  openReview: () => void;
  openOfflineAudio: () => void;
  openOfflineModels: () => void;
}) {
  const model = useReaderViewModel(materialId, source);
  const { document, result } = model;
  const readingActivity = useStudyInteraction(
    'reading',
    materialId,
    document?.contentVersion,
  );
  const listeningActivity = useStudyInteraction(
    'listening',
    materialId,
    document?.contentVersion,
  );
  const catalogLesson = model.catalogLesson;
  const { theme } = useUnistyles();
  const { showPopup, showToast } = useOverlays();
  const shownVersionNotice = useRef(false);

  useEffect(() => {
    if (versionUpdatedNotice && !shownVersionNotice.current) {
      shownVersionNotice.current = true;
      showToast('reader.versionUpdatedNotice', { tone: 'info' });
    }
  }, [versionUpdatedNotice, showToast]);

  const articleAudioDocument = useMemo(
    () =>
      document ? { ...document, translations: model.translations } : undefined,
    [document, model.translations],
  );
  const fontSize =
    document?.readingFontSize ?? theme.typography.reading.fontSize;
  const lineSpacing = document?.readingLineSpacing ?? 'standard';
  const [focusMode, setFocusMode] = useState(false);
  const [materialAudio, setMaterialAudio] = useState(false);
  const [playingSegmentId, setPlayingSegmentId] = useState<string | null>(null);
  const [audioSegmentId, setAudioSegmentId] = useState<string | null>(null);
  const [autoPlaySentence, setAutoPlaySentence] = useState(false);
  const [audioProvider, setAudioProvider] =
    useState<SampleAudioProvider>('kitten');
  const selectionButton = useRef<ComponentRef<typeof Pressable>>(null);
  const focusRequest = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (focusRequest.current !== null) {
        cancelAnimationFrame(focusRequest.current);
      }
    },
    [],
  );

  function returnFocus() {
    focusRequest.current = requestAnimationFrame(() => {
      focusRequest.current = null;
      if (selectionButton.current !== null) {
        AccessibilityInfo.sendAccessibilityEvent(
          selectionButton.current,
          'focus',
        );
      }
    });
  }
  const currentIndex =
    document?.segments.findIndex(
      item => item.id === (playingSegmentId ?? document.currentSegmentId),
    ) ?? -1;
  const {
    list,
    onListLayout,
    onContentSizeChange,
    onSentenceLayout,
    onScrollToIndexFailed,
    reduceMotion,
  } = useSentenceScroll({
    index: currentIndex,
    version: document?.contentVersion,
    fontSize,
    lineSpacing,
    dockOpen: materialAudio,
    followPlayback: materialAudio && playingSegmentId !== null,
  });
  const annotations = useMemo(() => {
    const grouped = new Map<string, Annotation[]>();
    for (const annotation of document?.annotations ?? []) {
      const items = grouped.get(annotation.segmentId);
      if (items) {
        items.push(annotation);
      } else {
        grouped.set(annotation.segmentId, [annotation]);
      }
    }
    return grouped;
  }, [document?.annotations]);

  const spacingLabels = {
    compact: 'reader.spacing.compact',
    standard: 'reader.spacing.standard',
    wide: 'reader.spacing.wide',
  } as const;

  function showPracticeOptions(segmentId: string) {
    const options = [
      {
        label: 'translation.title',
        action: openPractice,
        id: 'reader.practice.translation',
        icon: 'translate',
      },
      {
        label: 'listening.title',
        action: openListening,
        id: 'reader.practice.listening',
        icon: 'listening',
      },
      {
        label: 'recording.title',
        action: openRecording,
        id: 'reader.recording.open',
        icon: 'microphone',
      },
      {
        label: 'reader.practice.review',
        action: () => openReview(),
        id: 'reader.practice.review',
        icon: 'flashcard',
      },
    ] as const;
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          {options.map(option => (
            <Button
              key={option.id}
              t18n={option.label}
              variant="outline"
              icon={<Icon name={option.icon} size="sm" tone="action" />}
              onPress={() => {
                dismiss();
                option.action(segmentId);
              }}
              testID={option.id}
            />
          ))}
        </Block>
      ),
      { titleKey: 'practice.title' },
    );
  }

  function showFontOptions() {
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Button
            t18n="reader.focus.enter"
            variant="outline"
            testID="reader.focus.enter"
            onPress={() => {
              setAudioSegmentId(null);
              setFocusMode(true);
              dismiss();
            }}
          />
          <Text t18n="reader.fontSize" variant="label" />
          <View style={styles.modeOptions}>
            {theme.readingFontSizes.map(size => (
              <Button
                key={size}
                text={String(size)}
                variant={fontSize === size ? 'secondary' : 'outline'}
                onPress={async () => {
                  await model.setReadingPreference({ readingFontSize: size });
                  dismiss();
                }}
                testID={`reader.font.${size}`}
              />
            ))}
          </View>
          <Text t18n="reader.lineSpacing" variant="label" />
          {readingLineSpacings.map(value => (
            <Button
              key={value}
              t18n={spacingLabels[value]}
              selected={value === lineSpacing}
              variant={value === lineSpacing ? 'secondary' : 'outline'}
              onPress={async () => {
                await model.setReadingPreference({ readingLineSpacing: value });
                dismiss();
              }}
              testID={`reader.spacing.${value}`}
            />
          ))}
        </Block>
      ),
      { titleKey: 'reader.readingOptions', scroll: true },
    );
  }

  const controlsDisabled =
    model.saving || model.refreshing || model.translatingAll;
  const translatedCount = model.translations
    ? document?.segments.filter(segment => model.translations?.has(segment.id))
        .length ?? 0
    : 0;
  const hasUntranslatedSegments =
    document !== null && translatedCount < document.segments.length;
  const progress =
    document && currentIndex >= 0
      ? `${translate('reader.sentence')} ${currentIndex + 1}/${
          document.segments.length
        }`
      : undefined;

  const progressRatio =
    document && currentIndex >= 0
      ? (currentIndex + 1) / document.segments.length
      : 0;
  const currentSegment = document?.segments[currentIndex];

  function showArticleTools() {
    showPopup(
      ({ dismiss }) => (
        <Block gap="md">
          <Block gap="xs">
            <Text t18n="reader.translationMode" variant="label" />
            <View style={styles.modeOptions}>
              {readingModes.map(({ mode, label, id }) => (
                <Button
                  key={mode}
                  t18n={label}
                  variant={
                    model.translationMode === mode ? 'secondary' : 'outline'
                  }
                  selected={model.translationMode === mode}
                  onPress={() => {
                    model.setTranslationMode(mode);
                    dismiss();
                  }}
                  testID={`reader.mode.${id}`}
                />
              ))}
            </View>
          </Block>
          {model.offlineTranslationAvailable && (
            <Button
              t18n={
                hasUntranslatedSegments
                  ? 'offlineTranslation.translateArticle'
                  : 'reader.retranslateAll'
              }
              variant="outline"
              icon={<Icon name="sparkles" size="sm" tone="action" />}
              disabled={controlsDisabled || !model.translations}
              onPress={() => {
                dismiss();
                model.translateAll(!hasUntranslatedSegments);
              }}
              testID={
                hasUntranslatedSegments
                  ? 'reader.translation.translateAll'
                  : 'reader.translation.retranslateAll'
              }
            />
          )}
          {model.offlineTranslationAvailable &&
            catalogLesson &&
            hasUntranslatedSegments && (
              <Button
                t18n="reader.retranslateAll"
                variant="outline"
                disabled={controlsDisabled || !model.translations}
                onPress={() => {
                  dismiss();
                  model.translateAll(true);
                }}
                testID="reader.translation.retranslateAll"
              />
            )}
          <Button
            t18n="reader.audio.material.title"
            variant="outline"
            icon={<Icon name="listening" size="sm" tone="action" />}
            disabled={controlsDisabled}
            onPress={() => {
              dismiss();
              if (currentSegment) {
                openArticleAudio(currentSegment, true);
              }
            }}
            testID="reader.audio.article.menu"
          />
          <Button
            t18n="offlineTts.lesson"
            variant="outline"
            icon={<Icon name="download" size="sm" tone="action" />}
            onPress={() => {
              dismiss();
              openOfflineAudio();
            }}
            testID="reader.audio.offline"
          />
          <Button
            t18n="review.study.reader"
            variant="outline"
            icon={<Icon name="flashcard" size="sm" tone="action" />}
            onPress={() => {
              dismiss();
              openReview();
            }}
            testID="reader.study.flashcards"
          />
          <Button
            t18n="library.edit"
            variant="outline"
            icon={<Icon name="edit" size="sm" tone="action" />}
            disabled={controlsDisabled}
            onPress={() => {
              dismiss();
              model.editMaterial();
            }}
            testID="reader.edit"
          />
        </Block>
      ),
      { titleKey: 'reader.articleTools', scroll: true },
    );
  }

  function showAudioOptions(segment: ReaderSegment) {
    if (!document) return;
    const audioSource = {
      materialId,
      contentVersion: document.contentVersion,
      segmentId: segment.id,
      text: segment.text,
    };
    showPopup(
      ({ dismiss }) => (
        <ReaderAudioOptions
          initialProvider={audioProvider}
          source={audioSource}
          onSelectProvider={setAudioProvider}
          onSentence={provider => {
            dismiss();
            setAudioProvider(provider);
            setMaterialAudio(false);
            setPlayingSegmentId(null);
            setAutoPlaySentence(false);
            setAudioSegmentId(segment.id);
          }}
          onArticle={provider => {
            dismiss();
            setAudioProvider(provider);
            setAutoPlaySentence(false);
            setAudioSegmentId(null);
            setMaterialAudio(true);
          }}
        />
      ),
      { titleKey: 'reader.audio.options', scroll: true },
    );
  }

  async function openArticleAudio(segment: ReaderSegment, forceOpen = false) {
    if (materialAudio && !forceOpen) {
      setMaterialAudio(false);
      return;
    }
    if (!document) return;
    setAudioSegmentId(null);
    setAutoPlaySentence(false);
    setMaterialAudio(true);
  }

  function quickListenSentence(segment: ReaderSegment) {
    if (audioSegmentId === segment.id) {
      setAudioSegmentId(null);
      setAutoPlaySentence(false);
      return;
    }
    setMaterialAudio(false);
    setPlayingSegmentId(null);
    setAutoPlaySentence(true);
    setAudioSegmentId(segment.id);
  }

  function selectReadingSegment(segmentId: string) {
    setPlayingSegmentId(null);
    void model.selectSegment(segmentId);
  }

  function showSentenceTools(segment: ReaderSegment) {
    const items = annotations.get(segment.id) ?? [];
    const savedWords = new Map<string, string>();
    for (const mark of model.readerMarks?.(segment) ?? []) {
      if (mark.vocabularyId) savedWords.set(mark.vocabularyId, mark.text);
    }
    const fullHighlight = items.find(
      entry =>
        entry.kind === 'highlight' &&
        entry.start === 0 &&
        entry.end === segment.text.length,
    );
    const savedTranslation = model.translations?.get(segment.id);
    const translationVisible = model.isTranslationVisible(segment.id, items);
    showPopup(
      ({ dismiss }) => {
        // The overlay host has a single active surface. Release the tools before opening an editor.
        const choose = (action: () => void) => () => {
          dismiss();
          action();
        };
        return (
          <Block gap="sm">
            <Button
              t18n="reader.annotation.noteWord"
              variant="secondary"
              icon={<Icon name="note" size="sm" tone="onSelected" />}
              disabled={controlsDisabled}
              onPress={choose(() => model.showAnnotation(segment, returnFocus))}
              testID="reader.annotation.create"
            />
            {model.offlineTranslationAvailable && (
              <Button
                t18n="offlineTranslation.translate"
                variant="outline"
                icon={<Icon name="sparkles" size="sm" tone="action" />}
                disabled={!model.translations}
                onPress={choose(() => model.quickTranslate(segment))}
                testID="reader.translation.quick"
              />
            )}
            {savedTranslation && (
              <Button
                t18n={
                  translationVisible
                    ? 'reader.hideTranslation'
                    : 'reader.showTranslation'
                }
                variant="outline"
                icon={<Icon name="eye" size="sm" tone="action" />}
                onPress={choose(() =>
                  model.toggleTranslationVisibility(segment.id, items),
                )}
                testID="reader.translation.toggle"
              />
            )}
            <Button
              t18n={
                savedTranslation
                  ? 'reader.editTranslation'
                  : 'reader.addTranslation'
              }
              variant="outline"
              icon={<Icon name="translate" size="sm" tone="action" />}
              disabled={!model.translations}
              onPress={choose(() => model.editTranslation(segment))}
              testID="reader.translation.edit"
            />
            <Text t18n="reader.annotation.quickHighlight" variant="label" />
            <View style={styles.modeOptions}>
              {highlightColors.map(color => {
                const active = fullHighlight?.color === color;
                return (
                  <Pressable
                    key={color}
                    accessibilityRole="button"
                    accessibilityLabel={translate(highlightColorKeys[color])}
                    accessibilityState={{ selected: active }}
                    onPress={choose(() => model.quickHighlight(segment, color))}
                    style={styles.paletteOption}
                    testID={`reader.quickHighlight.${color}`}
                  >
                    <View style={styles.swatch(color, active)}>
                      {active && <Icon name="check" size="xs" />}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            {items.map(annotation => {
              const label = `${translate(
                annotation.kind === 'note'
                  ? 'reader.annotation.note'
                  : 'reader.annotation.highlightLabel',
              )} · ${annotation.note ?? annotation.text}`;
              return (
                <Pressable
                  key={annotation.id}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  onPress={choose(() =>
                    model.showAnnotation(segment, returnFocus, annotation),
                  )}
                  style={styles.annotationChip}
                  testID="reader.annotation.open"
                >
                  <View style={styles.annotationDot(annotation.color)} />
                  <View style={styles.list}>
                    <Text variant="bodySmall" numberOfLines={2}>
                      {label}
                    </Text>
                  </View>
                  <Icon name="chevronRight" size="xs" tone="muted" />
                </Pressable>
              );
            })}
            {[...savedWords].map(([id, word]) => (
              <Button
                key={id}
                text={`${translate(
                  'reader.annotation.editWordNote',
                )} · ${word}`}
                variant="outline"
                onPress={choose(() => model.editVocabularyNote(id))}
                testID="reader.vocabulary.editNote"
              />
            ))}
          </Block>
        );
      },
      { titleKey: 'reader.sentenceTools', scroll: true },
    );
  }

  return (
    <>
      <Header
        title={document?.title ?? translate('reader.title')}
        onBack={goBack}
        onContentLayout={({ nativeEvent }) =>
          model.setHeaderHeight(nativeEvent.layout.height)
        }
        testID="reader.header"
        rightAction={
          document &&
          (focusMode ? (
            <IconButton
              icon="eye"
              labelKey="reader.focus.exit"
              onPress={() => setFocusMode(false)}
              testID="reader.focus.exit"
            />
          ) : (
            <View style={styles.headerActions}>
              {currentSegment && (
                <IconButton
                  icon="listening"
                  labelKey="reader.audio.material.title"
                  onPress={() => openArticleAudio(currentSegment)}
                  disabled={controlsDisabled}
                  testID="reader.audio.article"
                />
              )}
              <IconButton
                icon="textSize"
                labelKey="reader.readingOptions"
                onPress={showFontOptions}
                testID="reader.font"
              />
              {currentSegment && (
                <IconButton
                  icon="more"
                  labelKey="reader.articleTools"
                  onPress={showArticleTools}
                  testID="reader.controls.toggle"
                />
              )}
            </View>
          ))
        }
      />
      <ScreenWrapper
        safeAreaEdges={['left', 'right']}
        contentWidth="full"
        padding="none"
        testID="reader.screen.root"
      >
        {!focusMode &&
          sampleHint &&
          document?.segments.some(segment => /\bhabit\b/i.test(segment.text)) &&
          document.segments.some(segment =>
            /clear my mind/i.test(segment.text),
          ) && (
            <View style={[styles.column, styles.screenTop]}>
              <ReaderSampleGuide />
            </View>
          )}
        {result === null ? (
          <View style={[styles.column, styles.screenTop]}>
            <Loading testID="reader.loading" />
          </View>
        ) : result.kind === 'left' ? (
          <View style={[styles.column, styles.screenTop]}>
            <ErrorState
              titleKey={readerErrorKey(result.error)}
              onRetry={model.reload}
              retryTestID="reader.retry"
              testID="reader.error"
            />
          </View>
        ) : document && document.segments.length === 0 ? (
          <View style={[styles.column, styles.screenTop]}>
            <EmptyState titleKey="reader.empty" testID="reader.empty" />
          </View>
        ) : (
          document && (
            <>
              {!focusMode && (
                <View
                  style={[
                    styles.column,
                    styles.screenTop,
                    styles.readingProgress,
                    materialAudio && styles.readingProgressWithAudio,
                  ]}
                >
                  <View style={styles.progressHeading}>
                    <Text
                      variant="caption"
                      tone="secondary"
                      accessibilityLiveRegion="polite"
                      testID="reader.progress"
                    >
                      {progress}
                    </Text>
                    {!!catalogLesson?.words.length && (
                      <ReaderSuggestionsButton
                        key={document.contentVersion}
                        materialId={materialId}
                        lesson={catalogLesson}
                        disabled={controlsDisabled}
                        getHeaderHeight={model.getHeaderHeight}
                      />
                    )}
                  </View>
                  <View
                    style={styles.progressTrack}
                    importantForAccessibility="no"
                  >
                    <View style={styles.progressFill(progressRatio)} />
                  </View>
                </View>
              )}
              {model.translatingAll && model.translateProgress && (
                <View style={[styles.column, styles.translateAllBar]}>
                  <View style={styles.translateAllInfo}>
                    <Text
                      variant="caption"
                      tone="action"
                      accessibilityLiveRegion="polite"
                      testID="reader.translation.progress"
                    >
                      {`${translate('reader.translatingAll')} ${
                        model.translateProgress.done
                      }/${model.translateProgress.total} ${translate(
                        'reader.translateAllCount',
                      )}`}
                    </Text>
                    <View
                      style={styles.progressTrack}
                      importantForAccessibility="no"
                    >
                      <View
                        style={styles.progressFill(
                          model.translateProgress.total > 0
                            ? model.translateProgress.done /
                                model.translateProgress.total
                            : 0,
                        )}
                      />
                    </View>
                  </View>
                  <Button
                    t18n="reader.cancelTranslateAll"
                    variant="outline"
                    onPress={model.cancelTranslateAll}
                    testID="reader.translation.cancelAll"
                  />
                </View>
              )}
              {model.writeError && (
                <View style={styles.column}>
                  <Text
                    t18n={readerErrorKey(model.writeError)}
                    tone="error"
                    variant="bodySmall"
                    accessibilityRole="alert"
                  />
                </View>
              )}
              <FlatList
                onTouchStart={readingActivity.touch}
                onScrollBeginDrag={readingActivity.touch}
                key={document.contentVersion}
                ref={list}
                style={styles.list}
                // Only inset the content so the native indicator sits at the viewport edge.
                contentContainerStyle={[styles.column, styles.listContent]}
                automaticallyAdjustsScrollIndicatorInsets={false}
                ListFooterComponent={
                  catalogLesson ? (
                    <CatalogReaderFooter
                      materialId={materialId}
                      translations={catalogLesson.translations}
                    />
                  ) : undefined
                }
                data={document.segments}
                extraData={[
                  currentIndex,
                  model.translationMode,
                  focusMode,
                  materialAudio,
                  fontSize,
                  lineSpacing,
                  document.annotations,
                  audioSegmentId,
                  audioProvider,
                  model.translations,
                  model.translatingAll,
                  model.isTranslationVisible,
                ]}
                keyExtractor={item => item.id}
                refreshing={model.refreshing}
                onRefresh={model.reload}
                onLayout={onListLayout}
                onContentSizeChange={onContentSizeChange}
                onScrollToIndexFailed={onScrollToIndexFailed}
                renderItem={({ item, index }) => {
                  const current = index === currentIndex;
                  const items = annotations.get(item.id) ?? [];
                  const savedTranslation = model.translations?.get(item.id);
                  const translationText =
                    savedTranslation?.text ??
                    model.catalogTranslations?.get(item.id);
                  const marks = model.readerMarks?.(item) ?? [];
                  const statuses = [...new Set(marks.map(mark => mark.status))];
                  const statusText = statuses
                    .map(status => translate(vocabularyStatusLabels[status]))
                    .join(', ');
                  const translationVisible = model.isTranslationVisible(
                    item.id,
                    items,
                  );
                  return (
                    <View
                      style={styles.sentenceCard}
                      testID={`reader.sentenceRow.${index}`}
                      onLayout={event => onSentenceLayout(index, event)}
                    >
                      <Block gap="xs">
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: current,
                            disabled: controlsDisabled,
                          }}
                          accessibilityLabel={[
                            item.text,
                            statusText,
                            ...visibleVocabularyGlosses(items, marks).flatMap(
                              mark =>
                                mark.meaning
                                  ? [`${mark.text} · ${mark.meaning}`]
                                  : [],
                            ),
                            ...items.flatMap(annotation =>
                              annotation.note
                                ? [`${annotation.text} · ${annotation.note}`]
                                : [],
                            ),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          disabled={controlsDisabled}
                          onPress={() => selectReadingSegment(item.id)}
                          style={[styles.sentence, current && styles.current]}
                          testID={`reader.sentence.${index}`}
                        >
                          <ReaderSentenceHighlight
                            active={current}
                            reduceMotion={reduceMotion}
                          />
                          <SentenceText
                            text={item.text}
                            annotations={items}
                            marks={marks}
                            fontSize={fontSize}
                            lineSpacing={lineSpacing}
                          />
                        </Pressable>
                        {translationText && translationVisible ? (
                          <View style={styles.translationBox}>
                            {savedTranslation?.origin === 'ai' &&
                              savedTranslation.provider === 'google-mlkit' && (
                                <TranslationReferenceHeading />
                              )}
                            <Text
                              testID={
                                current
                                  ? 'reader.translation.current'
                                  : undefined
                              }
                              tone="secondary"
                            >
                              {translationText}
                            </Text>
                            {savedTranslation?.origin === 'ai' &&
                              savedTranslation.provider === 'google-mlkit' && (
                                <TranslationAttribution />
                              )}
                          </View>
                        ) : (
                          !focusMode &&
                          translationVisible &&
                          !translationText &&
                          model.translations && (
                            <Text
                              t18n="reader.translationMissing"
                              variant="caption"
                              tone="secondary"
                            />
                          )
                        )}
                        {current && !focusMode && !materialAudio && (
                          <>
                            <ReaderSentenceActions
                              translation={
                                model.offlineTranslationAvailable ||
                                translationText
                                  ? {
                                      label: translationText
                                        ? translationVisible
                                          ? 'reader.hideTranslation'
                                          : 'reader.showTranslation'
                                        : 'offlineTranslation.translate',
                                      loading:
                                        model.translatingSentenceId === item.id,
                                      disabled:
                                        controlsDisabled ||
                                        !model.translations ||
                                        model.translatingAll ||
                                        (model.translatingSentenceId !== null &&
                                          model.translatingSentenceId !==
                                            item.id),
                                      run: () =>
                                        translationText && translationVisible
                                          ? model.toggleTranslationVisibility(
                                              item.id,
                                              items,
                                            )
                                          : model.quickTranslate(item),
                                    }
                                  : undefined
                              }
                              disabled={controlsDisabled}
                              listen={() => quickListenSentence(item)}
                              audioOptions={() => showAudioOptions(item)}
                              more={() => showSentenceTools(item)}
                              status={
                                statusText.length > 0
                                  ? `${translate(
                                      'vocabulary.status.match',
                                    )} · ${statusText}`
                                  : ''
                              }
                            />
                            {audioSegmentId === item.id && (
                              <SampleAudioPlayer
                                onPlaybackChange={listeningActivity.playback}
                                key={`${item.id}:${audioProvider}`}
                                autoPlay={autoPlaySentence}
                                onClose={() => {
                                  setAudioSegmentId(null);
                                  setAutoPlaySentence(false);
                                }}
                                provider={audioProvider}
                                onSetupOffline={openOfflineModels}
                                source={{
                                  materialId,
                                  segmentId: item.id,
                                  contentVersion: document.contentVersion,
                                  text: item.text,
                                }}
                              />
                            )}
                          </>
                        )}
                      </Block>
                    </View>
                  );
                }}
              />
              {materialAudio && audioProvider ? (
                <ThemedSafeAreaView
                  edges={['bottom']}
                  style={styles.audioDock}
                  testID="reader.audio.material.dock"
                >
                  <View style={styles.audioDockInner}>
                    <ReaderArticleAudio
                      onPlaybackChange={listeningActivity.playback}
                      key={`audio-${document.id}-${document.contentVersion}-${audioProvider}`}
                      document={articleAudioDocument ?? document}
                      provider={audioProvider}
                      selectedSegmentId={currentSegment?.id}
                      onPlaybackSegment={segmentId => {
                        setPlayingSegmentId(segmentId);
                        model.selectSegment(segmentId);
                      }}
                      onPrepareOffline={openOfflineAudio}
                      onClose={() => setMaterialAudio(false)}
                      headerActions={
                        !focusMode &&
                        currentSegment && (
                          <>
                            <IconButton
                              icon="listening"
                              labelKey="reader.audio.options"
                              onPress={() => showAudioOptions(currentSegment)}
                              testID="reader.audio.open"
                            />
                            <IconButton
                              icon="more"
                              labelKey="reader.sentenceTools"
                              onPress={() => showSentenceTools(currentSegment)}
                              testID="reader.sentenceTools.open"
                            />
                            <Button
                              iconOnly
                              icon={
                                <Icon name="note" size="sm" tone="action" />
                              }
                              variant="ghost"
                              t18n="reader.annotation.noteWord"
                              onPress={() =>
                                model.showAnnotation(
                                  currentSegment,
                                  returnFocus,
                                )
                              }
                              pressableRef={selectionButton}
                              testID="reader.select"
                            />
                          </>
                        )
                      }
                    />
                  </View>
                </ThemedSafeAreaView>
              ) : !focusMode && currentSegment ? (
                <ThemedSafeAreaView
                  edges={['bottom']}
                  style={styles.footerDock}
                >
                  <View style={styles.column}>
                    <View style={styles.footer} testID="reader.toolbar">
                      <IconButton
                        icon="back"
                        labelKey="reader.previous"
                        disabled={controlsDisabled || currentIndex <= 0}
                        onPress={() =>
                          selectReadingSegment(
                            document.segments[currentIndex - 1].id,
                          )
                        }
                        testID="reader.previous"
                      />
                      <View style={styles.footerActions}>
                        <Button
                          t18n="reader.annotation.noteWord"
                          icon={
                            <Icon name="note" size="sm" tone="onSelected" />
                          }
                          variant="secondary"
                          disabled={controlsDisabled}
                          onPress={() =>
                            model.showAnnotation(currentSegment, returnFocus)
                          }
                          pressableRef={selectionButton}
                          testID="reader.select"
                        />
                        <Button
                          t18n="practice.title"
                          variant="outline"
                          disabled={controlsDisabled}
                          onPress={() => showPracticeOptions(currentSegment.id)}
                          testID="reader.practice.open"
                        />
                      </View>
                      <IconButton
                        icon="chevronRight"
                        labelKey="reader.next"
                        disabled={
                          controlsDisabled ||
                          currentIndex >= document.segments.length - 1
                        }
                        onPress={() =>
                          selectReadingSegment(
                            document.segments[currentIndex + 1].id,
                          )
                        }
                        testID="reader.next"
                      />
                    </View>
                  </View>
                </ThemedSafeAreaView>
              ) : (
                <ThemedSafeAreaView edges={['bottom']} />
              )}
            </>
          )
        )}
      </ScreenWrapper>
    </>
  );
}
