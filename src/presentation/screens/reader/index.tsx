import { useUnistyles } from 'react-native-unistyles';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import type { StaticScreenProps } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { AccessibilityInfo, FlatList, Pressable, View } from 'react-native';

import type { ViewStyle } from 'react-native';

import type {
  Annotation,
  ReaderSegment,
} from '@/domain/entities/reader/reader';
import { vocabularyStatusLabels } from '@/presentation/components/vocabulary-editor/labels';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { SampleAudioPlayer } from '@/presentation/components/sample-audio-player';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

import { readingLineSpacings } from '@/domain/entities/reader/reader';
import { SentenceText } from './components/sentence-text';

import { readerErrorKey } from './error-key';
import { useReaderViewModel } from './hook';
import type { ReaderSource } from './hook';
import { styles } from './styles';

type ReaderRoute = StaticScreenProps<{
  materialId: string;
  source?: ReaderSource;
}>;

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
}: {
  materialId: string;
  source?: ReaderSource;
  goBack: () => void;
  openPractice: (segmentId: string) => void;
  openListening: (segmentId: string) => void;
  openRecording: (segmentId: string) => void;
}) {
  const model = useReaderViewModel(materialId, source);
  const { document, result } = model;
  const { theme } = useUnistyles();
  const { showPopup } = useOverlays();
  const fontSize =
    document?.readingFontSize ?? theme.typography.reading.fontSize;
  const lineSpacing = document?.readingLineSpacing ?? 'standard';
  const [audioSegmentId, setAudioSegmentId] = useState<string | null>(null);
  const list = useRef<FlatList<ReaderSegment>>(null);
  const scrollRetry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retries = useRef(0);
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

  useEffect(() => {
    retries.current = 0;
    if (currentIndex > 0) {
      list.current?.scrollToIndex({ index: currentIndex, animated: false });
    } else if (currentIndex === 0) {
      list.current?.scrollToOffset({ offset: 0, animated: false });
    }
    return () => {
      if (scrollRetry.current !== null) {
        clearTimeout(scrollRetry.current);
      }
    };
  }, [currentIndex, version, fontSize, lineSpacing]);

  const spacingLabels = {
    compact: 'reader.spacing.compact',
    standard: 'reader.spacing.standard',
    wide: 'reader.spacing.wide',
  } as const;

  function showFontOptions() {
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Text t18n="reader.fontSize" variant="label" />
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

  const controlsDisabled = model.saving || model.refreshing;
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
          document && (
            <Button
              t18n="reader.readingOptions"
              variant="ghost"
              onPress={showFontOptions}
              testID="reader.font"
            />
          )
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
              <Block gap="sm">
                <Text
                  variant="label"
                  accessibilityLiveRegion="polite"
                  testID="reader.progress"
                >
                  {progress}
                </Text>
                <View
                  style={styles.progressTrack}
                  importantForAccessibility="no"
                >
                  <View style={[styles.progressFill, progressStyle]} />
                </View>
                <Button
                  t18n="library.edit"
                  variant="ghost"
                  disabled={controlsDisabled}
                  onPress={model.editMaterial}
                  testID="reader.edit"
                />
                <View style={styles.modeOptions}>
                  <Button
                    t18n="reader.originalMode"
                    variant={model.bilingual ? 'outline' : 'secondary'}
                    selected={!model.bilingual}
                    onPress={() => model.setBilingual(false)}
                    testID="reader.mode.original"
                  />
                  <Button
                    t18n="reader.bilingualMode"
                    variant={model.bilingual ? 'secondary' : 'outline'}
                    selected={model.bilingual}
                    onPress={() => model.setBilingual(true)}
                    testID="reader.mode.bilingual"
                  />
                </View>
                {model.writeError && (
                  <Text
                    t18n={readerErrorKey(model.writeError)}
                    tone="error"
                    accessibilityRole="alert"
                  />
                )}
              </Block>
              <FlatList
                key={document.contentVersion}
                ref={list}
                style={styles.list}
                contentContainerStyle={styles.listContent}
                data={document.segments}
                keyExtractor={item => item.id}
                refreshing={model.refreshing}
                onRefresh={model.reload}
                onScrollToIndexFailed={({ index, averageItemLength }) => {
                  if (retries.current >= 4) {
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
                    list.current?.scrollToIndex({ index, animated: false });
                  }, 100);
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
                  return (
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
                      {model.bilingual &&
                        (savedTranslation ? (
                          <Text
                            testID={
                              current ? 'reader.translation.current' : undefined
                            }
                            tone="secondary"
                          >
                            {savedTranslation.text}
                          </Text>
                        ) : (
                          model.translations && (
                            <Text
                              t18n="reader.translationMissing"
                              variant="caption"
                              tone="secondary"
                            />
                          )
                        ))}
                      {current && (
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
                          <Button
                            t18n="reader.annotation.select"
                            variant="outline"
                            disabled={controlsDisabled}
                            onPress={() =>
                              model.showAnnotation(item, returnFocus)
                            }
                            pressableRef={selectionButton}
                            testID="reader.select"
                          />
                          <Button
                            t18n={
                              savedTranslation
                                ? 'reader.editTranslation'
                                : 'reader.addTranslation'
                            }
                            variant="ghost"
                            disabled={controlsDisabled || !model.translations}
                            onPress={() => model.editTranslation(item)}
                            testID="reader.translation.edit"
                          />
                          <Button
                            t18n={
                              audioSegmentId === item.id
                                ? 'sampleAudio.hide'
                                : 'sampleAudio.title'
                            }
                            variant="outline"
                            disabled={controlsDisabled}
                            onPress={() =>
                              setAudioSegmentId(currentId =>
                                currentId === item.id ? null : item.id,
                              )
                            }
                            testID="reader.audio.open"
                          />
                          <Button
                            t18n="recording.title"
                            variant="outline"
                            disabled={controlsDisabled}
                            onPress={() => openRecording(item.id)}
                            testID="reader.recording.open"
                          />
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
                          {items.map(annotation => (
                            <Button
                              key={annotation.id}
                              variant="ghost"
                              text={`${translate(
                                annotation.kind === 'note'
                                  ? 'reader.annotation.note'
                                  : 'reader.annotation.highlightLabel',
                              )} · ${annotation.note ?? annotation.text}`}
                              disabled={controlsDisabled}
                              onPress={() =>
                                model.showAnnotation(
                                  item,
                                  returnFocus,
                                  annotation,
                                )
                              }
                              testID="reader.annotation.open"
                            />
                          ))}
                        </>
                      )}
                    </Block>
                  );
                }}
              />
              <View style={styles.footer}>
                <Button
                  t18n="reader.previous"
                  variant="outline"
                  disabled={controlsDisabled || currentIndex <= 0}
                  onPress={() =>
                    model.selectSegment(document.segments[currentIndex - 1].id)
                  }
                  testID="reader.previous"
                />
                <Button
                  t18n="translation.title"
                  disabled={controlsDisabled || currentIndex < 0}
                  onPress={() =>
                    openPractice(document.segments[currentIndex].id)
                  }
                  testID="reader.practice.translation"
                />
                <Button
                  t18n="listening.title"
                  disabled={controlsDisabled || currentIndex < 0}
                  onPress={() =>
                    openListening(document.segments[currentIndex].id)
                  }
                  testID="reader.practice.listening"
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
                    model.selectSegment(document.segments[currentIndex + 1].id)
                  }
                  testID="reader.next"
                />
              </View>
            </>
          )
        )}
      </ScreenWrapper>
    </>
  );
}
