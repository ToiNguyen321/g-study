import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { isGeminiAvailable } from '@/app/feature-flags';
import { formatPlaybackSpeed } from '@/domain/entities/audio/sample-audio';
import type { OfflineConfig } from '@/domain/entities/audio/offline-tts';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { PlaybackSpeedPicker } from '@/presentation/components/playback-speed-picker';
import { Text } from '@/presentation/components/text';
import { offlineTtsErrorKey } from '@/presentation/utils/offline-tts-error';

import { useMaterialAudio } from './hook';
import type { MaterialAudioDocument } from './hook';
import { PlaybackTimeline } from './playback-timeline';
import { SentencePicker } from './sentence-picker';
import { styles } from './styles';

type MaterialAudioProps = {
  document: MaterialAudioDocument;
  onClose?: () => void;
  onPlaybackChange?: (playing: boolean) => void;
  offlineConfig?: OfflineConfig;
  selectedSegmentId?: string | null;
  onPlaybackSegment?: (segmentId: string) => void;
  onPrepareOffline?: () => void;
  embedded?: boolean;
  headerActions?: ReactNode;
  /** Saved-provider fallback may play cache but cannot authorize Gemini synthesis. */
  cacheOnly?: boolean;
};

/** Keeps the online player unmounted when only on-device speech is available. */
export function MaterialAudio(props: MaterialAudioProps) {
  if (!props.offlineConfig && !isGeminiAvailable()) return null;
  return <MaterialAudioPanel {...props} />;
}

function MaterialAudioPanel({
  document,
  onClose,
  onPlaybackChange,
  offlineConfig,
  selectedSegmentId,
  onPlaybackSegment,
  onPrepareOffline,
  embedded = false,
  headerActions,
  cacheOnly = false,
}: MaterialAudioProps) {
  const model = useMaterialAudio(document, offlineConfig);
  useEffect(() => {
    onPlaybackChange?.(model.confirmedPlaying);
  }, [model.confirmedPlaying, model.timeline?.elapsedMs, onPlaybackChange]);
  useEffect(() => () => onPlaybackChange?.(false), [onPlaybackChange]);
  const { showPopup } = useOverlays();
  const lastReported = useRef<string | null>(null);
  const { progress, busy, complete, error, timeline, startSegmentId } = model;
  const source = progress?.source;
  const playingSection = progress?.preparing === false;
  const playbackSegmentId = progress?.playbackSegmentId ?? source?.segmentId;

  useEffect(() => {
    if (!busy) {
      lastReported.current = null;
      return;
    }
    if (
      playingSection &&
      playbackSegmentId &&
      lastReported.current !== playbackSegmentId
    ) {
      lastReported.current = playbackSegmentId;
      onPlaybackSegment?.(playbackSegmentId);
    }
  }, [busy, playingSection, playbackSegmentId, onPlaybackSegment]);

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
  const head = segmentNumber(playbackSegmentId);
  const tail = progress?.playbackSegmentId
    ? head
    : segmentNumber(source?.article?.lastSegmentId);
  const sentenceRange =
    head > 0
      ? `${translate('reader.sentence')} ${head}${
          tail > head ? `–${tail}` : ''
        }/${document.segments.length}`
      : null;
  const playbackPhase = !playingSection
    ? 'reader.audio.material.preparingPart'
    : model.paused
    ? 'reader.audio.material.paused'
    : 'reader.audio.material.playingPart';
  const elapsed = timeline?.elapsedMs ?? model.lastPlayed?.positionMs;
  const duration = timeline?.totalMs ?? model.lastPlayed?.durationMs;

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

  function showSpeedPicker() {
    showPopup(
      () => (
        <PlaybackSpeedPicker
          initialSpeed={model.speed}
          onChange={model.setSpeed}
        />
      ),
      { titleKey: 'sampleAudio.speed' },
    );
  }

  const Panel = embedded ? View : Card;
  return (
    <Panel testID="reader.audio.material.panel">
      <Block gap="sm">
        <View style={styles.header}>
          <View style={styles.headerTitle}>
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
          </View>
          <View style={styles.actions}>
            {headerActions}
            {onClose && (
              <IconButton
                icon="close"
                labelKey="common.dismiss"
                onPress={onClose}
                testID="reader.audio.material.close"
              />
            )}
          </View>
        </View>
        {model.playingTrial && (
          <Text
            t18n="reader.audio.material.trialEstimate"
            variant="caption"
            tone="secondary"
          />
        )}
        {busy && (
          <View style={styles.nowPlaying}>
            {/* Keep the same status row as each section prepares and starts. */}
            <View
              style={styles.playbackStatus}
              accessibilityLiveRegion="polite"
            >
              <View style={styles.playbackPhase}>
                <Text
                  t18n={playbackPhase}
                  variant="caption"
                  tone="secondary"
                  numberOfLines={1}
                  testID="reader.audio.material.phase"
                />
              </View>
              {sentenceRange && (
                <Text
                  variant="caption"
                  tone="action"
                  numberOfLines={1}
                  testID="reader.audio.material.progress"
                >
                  {sentenceRange}
                </Text>
              )}
            </View>
          </View>
        )}
        {busy && (
          <PlaybackTimeline
            elapsed={elapsed ?? 0}
            duration={duration}
            disabled={!playingSection || !duration}
            onSeek={model.seekElapsed}
          />
        )}
        {busy && (
          <View style={styles.transport}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={translate('reader.audio.material.loop')}
              accessibilityState={{ selected: model.loop }}
              onPress={model.toggleLoop}
              style={({ pressed }) => [
                styles.secondaryControl(model.loop, false),
                !model.loop && pressed && styles.secondaryPressed,
              ]}
              testID="reader.audio.material.loop"
            >
              <Icon
                name="repeat"
                size="sm"
                tone={model.loop ? 'onSelected' : 'secondary'}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={translate('reader.audio.material.rewind')}
              accessibilityState={{ disabled: !playingSection }}
              disabled={!playingSection}
              onPress={model.rewindSection}
              style={({ pressed }) => [
                styles.secondaryControl(false, !playingSection),
                playingSection && pressed && styles.secondaryPressed,
              ]}
            >
              <Icon
                name="rewind"
                size="sm"
                tone={playingSection ? 'secondary' : 'muted'}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={translate(
                model.paused ? 'sampleAudio.play' : 'sampleAudio.pause',
              )}
              accessibilityState={{ disabled: !playingSection }}
              disabled={!playingSection}
              onPress={model.togglePause}
              style={({ pressed }) => [
                styles.playButton(!playingSection),
                playingSection && pressed && styles.playButtonPressed,
              ]}
              testID="reader.audio.material.playPause"
            >
              <Icon
                name={model.paused ? 'play' : 'pause'}
                size="md"
                tone={playingSection ? 'onPrimary' : 'muted'}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={translate('reader.audio.material.stop')}
              onPress={model.stop}
              style={({ pressed }) => [
                styles.secondaryControl(false, false),
                pressed && styles.secondaryPressed,
              ]}
              testID="reader.audio.material.stop"
            >
              <Icon name="stop" size="sm" tone="secondary" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${translate(
                'sampleAudio.speed',
              )} ${formatPlaybackSpeed(model.speed)}`}
              accessibilityState={{ selected: model.speed !== 1 }}
              onPress={showSpeedPicker}
              style={({ pressed }) => [
                styles.secondaryControl(model.speed !== 1, false),
                model.speed === 1 && pressed && styles.secondaryPressed,
              ]}
              testID="reader.audio.material.speed"
            >
              <Text
                variant="label"
                tone={model.speed !== 1 ? 'onSelected' : 'secondary'}
              >
                {formatPlaybackSpeed(model.speed)}
              </Text>
            </Pressable>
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={translate('reader.audio.material.jump')}
            onPress={showSentencePicker}
            style={({ pressed }) => [
              styles.pillChip,
              pressed && styles.secondaryPressed,
            ]}
            testID="reader.audio.material.jump"
          >
            <Text variant="label" tone="action">
              {translate('reader.audio.material.jump')}
            </Text>
          </Pressable>
          {selectedSegmentId && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={translate(
                'reader.audio.material.fromCurrent',
              )}
              onPress={() => model.jumpToSentence(selectedSegmentId)}
              style={({ pressed }) => [
                styles.pillChip,
                pressed && styles.secondaryPressed,
              ]}
              testID="reader.audio.material.jumpCurrent"
            >
              <Text variant="label" tone="secondary">
                {translate('reader.audio.material.fromCurrent')}
              </Text>
            </Pressable>
          )}
          {!busy && (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${translate(
                  'sampleAudio.speed',
                )} ${formatPlaybackSpeed(model.speed)}`}
                accessibilityState={{ selected: model.speed !== 1 }}
                onPress={showSpeedPicker}
                style={({ pressed }) => [
                  styles.secondaryControl(model.speed !== 1, false),
                  model.speed === 1 && pressed && styles.secondaryPressed,
                ]}
                testID="reader.audio.material.speed"
              >
                <Text
                  variant="label"
                  tone={model.speed !== 1 ? 'onSelected' : 'secondary'}
                >
                  {formatPlaybackSpeed(model.speed)}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={translate('reader.audio.material.loop')}
                accessibilityState={{ selected: model.loop }}
                onPress={model.toggleLoop}
                style={({ pressed }) => [
                  styles.secondaryControl(model.loop, false),
                  !model.loop && pressed && styles.secondaryPressed,
                ]}
                testID="reader.audio.material.loop"
              >
                <Icon
                  name="repeat"
                  size="xs"
                  tone={model.loop ? 'onSelected' : 'secondary'}
                />
                <Text
                  variant="label"
                  tone={model.loop ? 'onSelected' : 'secondary'}
                >
                  {translate('reader.audio.material.loop')}
                </Text>
              </Pressable>
            </>
          )}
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
                  variant="outline"
                  onPress={model.clearStart}
                />
              </View>
            )}
            <View style={styles.readyActions}>
              <View style={styles.readyAction}>
                <Button
                  t18n="reader.audio.material.cachedParts"
                  icon={<Icon name="play" size="sm" tone="onPrimary" />}
                  onPress={() => model.run(false)}
                  testID="reader.audio.material.cached"
                />
              </View>
              {(offlineConfig || cacheOnly) && onPrepareOffline && (
                <View style={styles.readyAction}>
                  <Button
                    t18n="offlineTts.lesson"
                    variant="outline"
                    onPress={onPrepareOffline}
                  />
                </View>
              )}
            </View>
            {!offlineConfig && !cacheOnly && (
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
                    variant="outline"
                    onPress={model.runTrial}
                    testID="reader.audio.material.trial"
                  />
                )}
              </>
            )}
          </Block>
        )}
        {busy && !embedded && source && (
          <View style={styles.nowPlaying}>
            <Text
              variant="bodySmall"
              tone="secondary"
              testID={
                offlineConfig
                  ? 'offlineTts.playback.sentence'
                  : 'reader.audio.material.section'
              }
            >
              {source.text}
            </Text>
          </View>
        )}
      </Block>
    </Panel>
  );
}
