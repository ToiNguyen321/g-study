import { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';

import type { OfflineConfig } from '@/domain/entities/audio/offline-tts';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { Text } from '@/presentation/components/text';
import { offlineTtsErrorKey } from '@/presentation/utils/offline-tts-error';

import { useMaterialAudio } from './hook';
import type { MaterialAudioDocument } from './hook';
import { PlaybackTimeline } from './playback-timeline';
import { SentencePicker } from './sentence-picker';
import { styles } from './styles';

const speeds = [0.75, 1, 1.25] as const;

/** Displays the current sentence or Gemini section and exposes exact sentence entry points. */
export function MaterialAudio({
  document,
  onClose,
  offlineConfig,
  selectedSegmentId,
  onPlaybackSegment,
  onPrepareOffline,
}: {
  document: MaterialAudioDocument;
  onClose?: () => void;
  offlineConfig?: OfflineConfig;
  selectedSegmentId?: string | null;
  onPlaybackSegment?: (segmentId: string) => void;
  onPrepareOffline?: () => void;
}) {
  const model = useMaterialAudio(document, offlineConfig);
  const { showPopup } = useOverlays();
  const lastReported = useRef<string | null>(null);
  const { progress, busy, complete, error, timeline, startSegmentId } = model;
  const source = progress?.source;
  const playingSection = progress?.preparing === false;

  useEffect(() => {
    if (!busy) lastReported.current = null;
    if (playingSection && source && lastReported.current !== source.segmentId) {
      lastReported.current = source.segmentId;
      onPlaybackSegment?.(source.segmentId);
    }
  }, [busy, playingSection, source, onPlaybackSegment]);

  const sentenceNumbers = useMemo(
    () =>
      new Map(
        document.segments.map((segment, index) => [segment.id, index + 1]),
      ),
    [document.segments],
  );
  const segmentNumber = (id?: string | null) =>
    id ? sentenceNumbers.get(id) ?? 0 : 0;
  const startNumber = segmentNumber(startSegmentId);
  const resumeNumber = segmentNumber(model.quotaResumeSegmentId);
  const head = segmentNumber(source?.segmentId);
  const tail = segmentNumber(source?.article?.lastSegmentId);
  const elapsed = timeline?.elapsedMs ?? progress?.positionMs;
  const duration = timeline?.totalMs ?? progress?.durationMs;

  function showSentencePicker() {
    showPopup(
      ({ dismiss }) => (
        <SentencePicker
          initial={segmentNumber(selectedSegmentId) || head || startNumber || 1}
          total={document.segments.length}
          onPick={index => {
            dismiss();
            model.jumpToSentence(document.segments[index].id);
          }}
        />
      ),
      { titleKey: 'reader.audio.material.jump', scroll: true },
    );
  }

  function showSpeedOptions() {
    showPopup(
      ({ dismiss }) => (
        <View style={styles.actions}>
          {speeds.map(value => (
            <Button
              key={value}
              text={`${value}×`}
              selected={model.speed === value}
              variant={model.speed === value ? 'secondary' : 'outline'}
              onPress={() => {
                dismiss();
                model.setSpeed(value);
              }}
            />
          ))}
        </View>
      ),
      { titleKey: 'sampleAudio.speed' },
    );
  }

  return (
    <Card testID="reader.audio.material.panel">
      <Block gap="sm">
        <View style={styles.header}>
          <Block gap="xs">
            <Text t18n="reader.audio.material.title" variant="label" />
            <Text
              t18n={
                offlineConfig
                  ? 'reader.audio.provider.kitten'
                  : 'reader.audio.provider.gemini'
              }
              variant="caption"
              tone="secondary"
            />
          </Block>
          {onClose && (
            <IconButton
              icon="close"
              labelKey="common.dismiss"
              onPress={onClose}
              testID="reader.audio.material.close"
            />
          )}
        </View>
        {model.playingTrial && (
          <Text
            t18n="reader.audio.material.trialEstimate"
            variant="caption"
            tone="secondary"
          />
        )}
        {progress && source && (
          <View style={styles.nowPlaying}>
            <Block gap="xs">
              <Text
                variant="caption"
                tone="action"
                accessibilityLiveRegion="polite"
                testID="reader.audio.material.progress"
              >
                {`${translate(
                  progress.preparing
                    ? 'reader.audio.material.preparingPart'
                    : 'reader.audio.material.position',
                )} · ${translate('reader.sentence')} ${head}${
                  tail > head ? `–${tail}` : ''
                }/${document.segments.length}`}
              </Text>
              <Text
                variant="bodySmall"
                tone="secondary"
                numberOfLines={2}
                testID={
                  offlineConfig
                    ? 'offlineTts.playback.sentence'
                    : 'reader.audio.material.section'
                }
              >
                {source.text}
              </Text>
            </Block>
          </View>
        )}
        {playingSection && elapsed !== undefined && duration !== undefined && (
          <PlaybackTimeline
            elapsed={elapsed}
            duration={duration}
            onSeek={model.seekElapsed}
          />
        )}
        {busy && (
          <View style={styles.transport}>
            <IconButton
              icon="rotate"
              labelKey="reader.audio.material.rewind"
              disabled={!playingSection}
              onPress={model.rewindSection}
            />
            <Button
              iconOnly
              icon={
                <Icon name={model.paused ? 'play' : 'pause'} tone="onPrimary" />
              }
              t18n={model.paused ? 'sampleAudio.play' : 'sampleAudio.pause'}
              disabled={!playingSection}
              onPress={model.togglePause}
              testID="reader.audio.material.playPause"
            />
            <IconButton
              icon="stop"
              labelKey="reader.audio.material.stop"
              onPress={model.stop}
              testID="reader.audio.material.stop"
            />
          </View>
        )}
        {complete && (
          <Text
            testID="reader.audio.material.complete"
            tone="secondary"
            variant="caption"
          >
            {complete.played === 0
              ? translate('reader.audio.material.empty')
              : `${translate('reader.audio.material.completed')} ${
                  complete.played
                } · ${translate('reader.audio.material.skipped')} ${
                  complete.skipped
                }`}
          </Text>
        )}
        {error && (
          <Text
            accessibilityRole="alert"
            tone="error"
            t18n={
              error.code === 'missing'
                ? model.playingTrial
                  ? 'reader.audio.material.trialMissing'
                  : offlineConfig
                  ? 'offlineTts.playbackGap'
                  : 'reader.audio.material.sentenceMissing'
                : offlineTtsErrorKey(error)
            }
          />
        )}
        <View style={styles.actions}>
          <Button
            t18n="reader.audio.material.jump"
            variant="outline"
            onPress={showSentencePicker}
            testID="reader.audio.material.jump"
          />
          {selectedSegmentId && (
            <Button
              t18n="reader.audio.material.fromCurrent"
              variant="ghost"
              onPress={() => model.jumpToSentence(selectedSegmentId)}
              testID="reader.audio.material.jumpCurrent"
            />
          )}
          <Button
            text={`${translate('sampleAudio.speed')} · ${model.speed}×`}
            variant="ghost"
            onPress={showSpeedOptions}
          />
        </View>
        {!busy && (
          <Block gap="xs">
            {startNumber > 0 && (
              <View style={styles.actions}>
                <Text variant="caption" tone="secondary">
                  {`${translate(
                    'reader.audio.material.startFrom',
                  )} ${startNumber}`}
                </Text>
                <Button
                  t18n="reader.audio.material.clearStart"
                  variant="ghost"
                  onPress={model.clearStart}
                />
              </View>
            )}
            <Button
              t18n="reader.audio.material.cachedParts"
              icon={<Icon name="play" size="sm" tone="onPrimary" />}
              onPress={() => model.run(false)}
              testID="reader.audio.material.cached"
            />
            {offlineConfig ? (
              onPrepareOffline && (
                <Button
                  t18n="offlineTts.lesson"
                  variant="ghost"
                  onPress={onPrepareOffline}
                />
              )
            ) : (
              <>
                {resumeNumber > 0 && (
                  <Text tone="secondary" variant="caption">
                    {`${translate(
                      'reader.audio.material.quotaResumeFrom',
                    )} ${resumeNumber}`}
                  </Text>
                )}
                <Button
                  t18n={
                    resumeNumber > 0
                      ? 'reader.audio.material.quotaResume'
                      : 'reader.audio.material.generate'
                  }
                  variant="outline"
                  onPress={
                    resumeNumber > 0
                      ? model.resumeAfterQuota
                      : () => model.run(true)
                  }
                  testID="reader.audio.material.generate"
                />
                <Text
                  tone="secondary"
                  variant="caption"
                  testID="reader.audio.material.requestCount"
                >
                  {`${translate('reader.audio.material.requestCount')} ${
                    model.requestCount
                  }`}
                </Text>
                <Text
                  t18n="reader.audio.material.disclosure"
                  tone="secondary"
                  variant="caption"
                />
                {model.trialAvailable && (
                  <Button
                    t18n="reader.audio.material.trial"
                    variant="ghost"
                    onPress={model.runTrial}
                    testID="reader.audio.material.trial"
                  />
                )}
              </>
            )}
          </Block>
        )}
      </Block>
    </Card>
  );
}
