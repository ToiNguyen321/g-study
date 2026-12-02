import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { AccessibilityInfo, FlatList, Pressable, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import type { StaticScreenProps } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useUnistyles } from 'react-native-unistyles';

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
import { vocabularyStatusLabels } from '@/presentation/components/vocabulary-editor/labels';

import { MaterialAudio } from './components/material-audio';
import { SentenceText } from './components/sentence-text';
import { readerErrorKey } from './error-key';
import { useReaderViewModel } from './hook';
import type { ReaderSource, ReaderTranslationMode } from './hook';
import { styles } from './styles';

type ReaderRoute = StaticScreenProps<{
  materialId: string;
  source?: ReaderSource;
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
  return (
    <ReaderContent
      key={`${materialId}:${source?.segmentId ?? ''}:${
        source?.contentVersion ?? ''
      }`}
      source={source}
      materialId={materialId}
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
    />
  );
}

function ReaderContent({
  materialId,
  source,
  goBack,
  openPractice,
  openListening,
  openRecording,
  openReview,
}: {
  materialId: string;
  source?: ReaderSource;
  goBack: () => void;
  openPractice: (segmentId: string) => void;
  openListening: (segmentId: string) => void;
  openRecording: (segmentId: string) => void;
  openReview: () => void;
}) {
  const model = useReaderViewModel(materialId, source);
  const { document, result } = model;
  const { theme } = useUnistyles();
  const { showPopup } = useOverlays();
  const fontSize =
    document?.readingFontSize ?? theme.typography.reading.fontSize;
  const lineSpacing = document?.readingLineSpacing ?? 'standard';
  const [focusMode, setFocusMode] = useState(false);
  const [materialAudio, setMaterialAudio] = useState(false);
  const [controlsExpanded, setControlsExpanded] = useState(false);
  const [audioSegmentId, setAudioSegmentId] = useState<string | null>(null);
  const list = useRef<FlatList<ReaderSegment>>(null);
  const scrollRetry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollFrame = useRef<number | null>(null);
  const pendingScrollIndex = useRef<number | null>(null);
  const retries = useRef(0);
  const selectionButton = useRef<ComponentRef<typeof Pressable>>(null);
  const focusRequest = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (focusRequest.current !== null) {
        cancelAnimationFrame(focusRequest.current);
      }
      if (scrollFrame.current !== null) {
        cancelAnimationFrame(scrollFrame.current);
      }
      if (scrollRetry.current !== null) {
        clearTimeout(scrollRetry.current);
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
      item => item.id === document.currentSegmentId,
    ) ?? -1;
  const version = document?.contentVersion;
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

  function scrollToSentence(index: number) {
    if (scrollFrame.current !== null) {
      cancelAnimationFrame(scrollFrame.current);
    }
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = null;
      if (index === 0) {
        list.current?.scrollToOffset({ offset: 0, animated: true });
      } else if (index > 0) {
        list.current?.scrollToIndex({
          index,
          animated: true,
          viewPosition: 0.12,
        });
      }
    });
  }

  useEffect(() => {
    retries.current = 0;
    if (currentIndex < 0) {
      pendingScrollIndex.current = null;
      return;
    }
    pendingScrollIndex.current = currentIndex;
    scrollToSentence(currentIndex);
    return () => {
      if (scrollFrame.current !== null) {
        cancelAnimationFrame(scrollFrame.current);
        scrollFrame.current = null;
      }
      if (scrollRetry.current !== null) {
        clearTimeout(scrollRetry.current);
        scrollRetry.current = null;
      }
    };
  }, [currentIndex, version, fontSize, lineSpacing]);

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

  const progressStyle: ViewStyle = {
    width:
      document && currentIndex >= 0
        ? `${((currentIndex + 1) / document.segments.length) * 100}%`
        : '0%',
  };

  return (
    <>
      <Header
        title={document?.title ?? translate('reader.title')}
        onBack={goBack}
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
            <IconButton
              icon="textSize"
              labelKey="reader.readingOptions"
              onPress={showFontOptions}
              testID="reader.font"
            />
          ))
        }
      />
      <ScreenWrapper
        contentWidth="reader"
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="reader.screen.root"
      >
        {result === null ? (
          <Loading testID="reader.loading" />
        ) : result.kind === 'left' ? (
          <ErrorState
            titleKey={readerErrorKey(result.error)}
            onRetry={model.reload}
            retryTestID="reader.retry"
            testID="reader.error"
          />
        ) : document && document.segments.length === 0 ? (
          <EmptyState titleKey="reader.empty" testID="reader.empty" />
        ) : (
          document && (
            <>
              {materialAudio && (
                <MaterialAudio
                  key={`audio-${document.id}-${document.contentVersion}`}
                  document={document}
                  onClose={() => setMaterialAudio(false)}
                />
              )}
              {!focusMode && (
                <View style={styles.readerControls}>
                  <View style={styles.compactToolbar}>
                    <Text
                      variant="caption"
                      accessibilityLiveRegion="polite"
                      testID="reader.progress"
                    >
                      {progress}
                    </Text>
                    <View style={styles.compactActions}>
                      <Button
                        t18n={
                          model.translationMode === 'all'
                            ? 'reader.mode.original'
                            : 'reader.mode.all'
                        }
                        variant="ghost"
                        onPress={() =>
                          model.setTranslationMode(
                            model.translationMode === 'all' ? 'manual' : 'all',
                          )
                        }
                        testID="reader.mode.toggle"
                      />
                      <IconButton
                        icon="textSize"
                        labelKey="reader.readingOptions"
                        onPress={showFontOptions}
                        testID="reader.font"
                      />
                      <IconButton
                        icon="edit"
                        labelKey="library.edit"
                        onPress={model.editMaterial}
                        disabled={controlsDisabled}
                        testID="reader.edit"
                      />
                      <IconButton
                        icon="more"
                        labelKey={
                          controlsExpanded
                            ? 'reader.controls.less'
                            : 'reader.controls.more'
                        }
                        onPress={() => setControlsExpanded(value => !value)}
                        testID="reader.controls.toggle"
                      />
                    </View>
                  </View>
                  <View
                    style={styles.compactProgressTrack}
                    importantForAccessibility="no"
                  >
                    <View style={[styles.progressFill, progressStyle]} />
                  </View>
                  {(model.translatingAll || hasUntranslatedSegments) && (
                    <View style={styles.translateAllBar}>
                      {model.translatingAll && model.translateProgress ? (
                        <>
                          <Text variant="caption" tone="action">
                            {`${translate('reader.translatingAll')} ${
                              model.translateProgress.done
                            }/${model.translateProgress.total} ${translate(
                              'reader.translateAllCount',
                            )}`}
                          </Text>
                          <Button
                            t18n="reader.cancelTranslateAll"
                            variant="outline"
                            onPress={model.cancelTranslateAll}
                            testID="reader.translation.cancelAll"
                          />
                        </>
                      ) : (
                        <Button
                          t18n="reader.translateAll"
                          variant="secondary"
                          icon={
                            <Icon name="sparkles" size="sm" tone="onSelected" />
                          }
                          disabled={controlsDisabled || !model.translations}
                          onPress={() => model.translateAll(false)}
                          testID="reader.translation.translateAll"
                        />
                      )}
                    </View>
                  )}
                  {controlsExpanded && (
                    <Block gap="sm">
                      <View style={styles.modeOptions}>
                        {readingModes.map(({ mode, label, id }) => (
                          <Button
                            key={mode}
                            t18n={label}
                            variant={
                              model.translationMode === mode
                                ? 'secondary'
                                : 'outline'
                            }
                            selected={model.translationMode === mode}
                            onPress={() => model.setTranslationMode(mode)}
                            testID={`reader.mode.${id}`}
                          />
                        ))}
                        <Button
                          t18n={
                            hasUntranslatedSegments
                              ? 'reader.translateAll'
                              : 'reader.retranslateAll'
                          }
                          variant="outline"
                          icon={
                            <Icon name="sparkles" size="sm" tone="action" />
                          }
                          loading={model.translatingAll}
                          disabled={controlsDisabled || !model.translations}
                          onPress={() =>
                            model.translateAll(!hasUntranslatedSegments)
                          }
                          testID="reader.translation.retranslateAll"
                        />
                        {!materialAudio && (
                          <Button
                            t18n="reader.audio.material.title"
                            variant="outline"
                            icon={
                              <Icon name="listening" size="sm" tone="action" />
                            }
                            onPress={() => {
                              setAudioSegmentId(null);
                              setMaterialAudio(true);
                            }}
                            testID="reader.audio.material.open"
                          />
                        )}
                      </View>
                      {model.writeError && (
                        <Text
                          t18n={readerErrorKey(model.writeError)}
                          tone="error"
                          accessibilityRole="alert"
                        />
                      )}
                    </Block>
                  )}
                </View>
              )}
              <FlatList
                key={document.contentVersion}
                ref={list}
                style={styles.list}
                contentContainerStyle={styles.listContent}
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
                  model.translations,
                  model.translatingSegmentId,
                  model.translatingAll,
                  model.isTranslationVisible,
                ]}
                keyExtractor={item => item.id}
                refreshing={model.refreshing}
                onRefresh={model.reload}
                onScrollToIndexFailed={({ index, averageItemLength }) => {
                  if (retries.current >= 8) {
                    return;
                  }
                  retries.current += 1;
                  list.current?.scrollToOffset({
                    offset: Math.max(0, index * averageItemLength),
                    animated: false,
                  });
                  if (scrollRetry.current !== null) {
                    clearTimeout(scrollRetry.current);
                  }
                  scrollRetry.current = setTimeout(() => {
                    scrollToSentence(index);
                  }, 80);
                }}
                renderItem={({ item, index }) => {
                  const current = index === currentIndex;
                  const items = annotations.get(item.id) ?? [];
                  const savedTranslation = model.translations?.get(item.id);
                  const marks = model.readerMarks?.(item) ?? [];
                  const statuses = [...new Set(marks.map(mark => mark.status))];
                  const statusText = statuses
                    .map(status => translate(vocabularyStatusLabels[status]))
                    .join(', ');
                  const fullHighlight = items.find(
                    entry =>
                      entry.kind === 'highlight' &&
                      entry.start === 0 &&
                      entry.end === item.text.length,
                  );
                  const hasNote = items.some(annotation =>
                    Boolean(annotation.note?.trim()),
                  );
                  const translationVisible = model.isTranslationVisible(
                    item.id,
                    hasNote,
                  );
                  return (
                    <View
                      style={styles.sentenceCard}
                      onLayout={
                        current
                          ? () => {
                              if (pendingScrollIndex.current === index) {
                                pendingScrollIndex.current = null;
                                scrollToSentence(index);
                              }
                            }
                          : undefined
                      }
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
                            ...items.flatMap(annotation =>
                              annotation.note
                                ? [`${annotation.text} · ${annotation.note}`]
                                : [],
                            ),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          disabled={controlsDisabled}
                          onPress={() => model.selectSegment(item.id)}
                          style={[styles.sentence, current && styles.current]}
                          testID={`reader.sentence.${index}`}
                        >
                          <SentenceText
                            text={item.text}
                            annotations={items}
                            marks={marks}
                            fontSize={fontSize}
                            lineSpacing={lineSpacing}
                          />
                        </Pressable>
                        {savedTranslation && translationVisible ? (
                          <View style={styles.translationBox}>
                            <Text
                              testID={
                                current
                                  ? 'reader.translation.current'
                                  : undefined
                              }
                              tone="secondary"
                            >
                              {savedTranslation.text}
                            </Text>
                          </View>
                        ) : (
                          !focusMode &&
                          translationVisible &&
                          !savedTranslation &&
                          model.translations && (
                            <Text
                              t18n="reader.translationMissing"
                              variant="caption"
                              tone="secondary"
                            />
                          )
                        )}
                        {current && !focusMode && (
                          <>
                            {statusText.length > 0 && (
                              <Text
                                variant="caption"
                                testID="reader.vocabulary.status"
                              >
                                {`${translate(
                                  'vocabulary.status.match',
                                )} · ${statusText}`}
                              </Text>
                            )}
                            <View style={styles.quickBar}>
                              <Icon
                                name="highlighter"
                                size="sm"
                                tone="secondary"
                              />
                              <Text
                                t18n="reader.annotation.quickHighlight"
                                variant="caption"
                                tone="secondary"
                              />
                              {highlightColors.map(color => {
                                const active = fullHighlight?.color === color;
                                return (
                                  <Pressable
                                    key={color}
                                    accessibilityRole="button"
                                    accessibilityLabel={translate(
                                      highlightColorKeys[color],
                                    )}
                                    accessibilityState={{
                                      selected: active,
                                      disabled: controlsDisabled,
                                    }}
                                    disabled={controlsDisabled}
                                    onPress={() =>
                                      model.quickHighlight(item, color)
                                    }
                                    style={styles.swatch(color, active)}
                                    testID={`reader.quickHighlight.${color}`}
                                  >
                                    {active && (
                                      <Icon
                                        name="check"
                                        size="xs"
                                        tone="primary"
                                      />
                                    )}
                                  </Pressable>
                                );
                              })}
                            </View>
                            <View style={styles.sentenceActions}>
                              <Button
                                t18n="reader.quickTranslate"
                                variant="secondary"
                                icon={
                                  <Icon
                                    name="sparkles"
                                    size="sm"
                                    tone="onSelected"
                                  />
                                }
                                loading={model.translatingSegmentId === item.id}
                                disabled={
                                  controlsDisabled ||
                                  !model.translations ||
                                  model.translatingSegmentId !== null
                                }
                                onPress={() => model.quickTranslate(item)}
                                testID="reader.translation.quick"
                              />
                              {savedTranslation && (
                                <Button
                                  t18n={
                                    translationVisible
                                      ? 'reader.hideTranslation'
                                      : 'reader.showTranslation'
                                  }
                                  variant="outline"
                                  icon={
                                    <Icon name="eye" size="sm" tone="action" />
                                  }
                                  disabled={controlsDisabled}
                                  onPress={() =>
                                    model.toggleTranslationVisibility(
                                      item.id,
                                      hasNote,
                                    )
                                  }
                                  testID="reader.translation.toggle"
                                />
                              )}
                              <Button
                                t18n="reader.annotation.select"
                                variant="outline"
                                icon={
                                  <Icon
                                    name="palette"
                                    size="sm"
                                    tone="action"
                                  />
                                }
                                disabled={controlsDisabled}
                                onPress={() =>
                                  model.showAnnotation(item, returnFocus)
                                }
                                pressableRef={selectionButton}
                                testID="reader.select"
                              />
                              {!materialAudio && (
                                <Button
                                  t18n={
                                    audioSegmentId === item.id
                                      ? 'sampleAudio.hide'
                                      : 'sampleAudio.title'
                                  }
                                  variant="outline"
                                  icon={
                                    <Icon
                                      name="volume"
                                      size="sm"
                                      tone="action"
                                    />
                                  }
                                  disabled={controlsDisabled}
                                  onPress={() =>
                                    setAudioSegmentId(currentId =>
                                      currentId === item.id ? null : item.id,
                                    )
                                  }
                                  testID="reader.audio.open"
                                />
                              )}
                              <Button
                                t18n={
                                  savedTranslation
                                    ? 'reader.editTranslation'
                                    : 'reader.addTranslation'
                                }
                                variant="ghost"
                                icon={
                                  <Icon
                                    name="translate"
                                    size="sm"
                                    tone="action"
                                  />
                                }
                                disabled={
                                  controlsDisabled || !model.translations
                                }
                                onPress={() => model.editTranslation(item)}
                                testID="reader.translation.edit"
                              />
                            </View>
                            {audioSegmentId === item.id && (
                              <SampleAudioPlayer
                                key={item.id}
                                source={{
                                  materialId,
                                  segmentId: item.id,
                                  contentVersion: document.contentVersion,
                                  text: item.text,
                                }}
                              />
                            )}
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
                                  accessibilityState={{
                                    disabled: controlsDisabled,
                                  }}
                                  disabled={controlsDisabled}
                                  onPress={() =>
                                    model.showAnnotation(
                                      item,
                                      returnFocus,
                                      annotation,
                                    )
                                  }
                                  style={styles.annotationChip}
                                  testID="reader.annotation.open"
                                >
                                  <View
                                    style={styles.annotationDot(
                                      annotation.color,
                                    )}
                                  />
                                  <View style={styles.list}>
                                    <Text variant="bodySmall" numberOfLines={2}>
                                      {label}
                                    </Text>
                                  </View>
                                  <Icon
                                    name="chevronRight"
                                    size="xs"
                                    tone="muted"
                                  />
                                </Pressable>
                              );
                            })}
                          </>
                        )}
                      </Block>
                    </View>
                  );
                }}
              />
              {!focusMode && controlsExpanded && (
                <View style={styles.footer}>
                  <Button
                    t18n="reader.previous"
                    variant="outline"
                    disabled={controlsDisabled || currentIndex <= 0}
                    onPress={() =>
                      model.selectSegment(
                        document.segments[currentIndex - 1].id,
                      )
                    }
                    testID="reader.previous"
                  />
                  <Button
                    t18n="practice.title"
                    disabled={controlsDisabled || currentIndex < 0}
                    onPress={() =>
                      showPracticeOptions(document.segments[currentIndex].id)
                    }
                    testID="reader.practice.open"
                  />
                  <Button
                    t18n="reader.next"
                    variant="outline"
                    disabled={
                      controlsDisabled ||
                      currentIndex < 0 ||
                      currentIndex >= document.segments.length - 1
                    }
                    onPress={() =>
                      model.selectSegment(
                        document.segments[currentIndex + 1].id,
                      )
                    }
                    testID="reader.next"
                  />
                </View>
              )}
            </>
          )
        )}
      </ScreenWrapper>
    </>
  );
}
