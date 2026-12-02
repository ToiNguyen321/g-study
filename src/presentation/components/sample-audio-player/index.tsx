import { useEffect, useState } from 'react';

import { View } from 'react-native';

import { sampleAudioVoices } from '@/domain/entities/audio/sample-audio';
import type {
  AudioFailure,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Loading } from '@/presentation/components/loading';
import { Text } from '@/presentation/components/text';
import { studyAiErrorKey } from '@/presentation/utils/study-ai-error';

import { useSampleAudioPlayer } from './hook';
import { styles } from './styles';

const errorKeys = {
  missing: 'sampleAudio.missing',
  storage: 'sampleAudio.storage',
  stale: 'reader.error.stale',
  unavailable: 'sampleAudio.unavailable',
  invalidAudio: 'sampleAudio.invalid',
  cancelled: 'sampleAudio.cancelled',
} satisfies Record<Exclude<AudioFailure['code'], 'ai'>, TranslationKey>;

function clock(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function SampleAudioPlayer({
  source,
  cacheOnly = false,
  onActivityChange,
}: {
  source: SampleAudioSource;
  cacheOnly?: boolean;
  onActivityChange?: (active: boolean) => void;
}) {
  const {
    asset,
    state,
    generating,
    error,
    generate,
    control,
    reload,
    voice,
    selectVoice,
    savingVoice,
    voiceError,
  } = useSampleAudioPlayer(source, cacheOnly);
  const [showVoices, setShowVoices] = useState(false);
  useEffect(() => {
    onActivityChange?.(generating || state?.playing === true);
    return () => onActivityChange?.(false);
  }, [generating, state?.playing, onActivityChange]);
  const position = state?.positionMs ?? 0;
  const duration = state?.durationMs ?? asset?.durationMs;
  const progress = duration
    ? Math.min(100, Math.round((position / duration) * 100))
    : 0;

  return (
    <Card testID="sampleAudio.root">
      <Block gap="sm">
        <Button
          t18n="sampleAudio.voice"
          variant="ghost"
          selected={showVoices}
          onPress={() => setShowVoices(value => !value)}
          testID="sampleAudio.voice.options"
        />
        {showVoices && (
          <View style={styles.options}>
            {sampleAudioVoices.map(option => (
              <Button
                key={option}
                t18n={`sampleAudio.voice.${option}`}
                variant={voice === option ? 'secondary' : 'outline'}
                selected={voice === option}
                disabled={generating || savingVoice}
                onPress={() => selectVoice(option)}
                testID={`sampleAudio.voice.${option}`}
              />
            ))}
          </View>
        )}
        {voiceError && (
          <Text
            t18n="sampleAudio.voice.error"
            tone="error"
            accessibilityRole="alert"
          />
        )}
        {asset === undefined && !error && <Loading />}
        {asset === undefined && error && (
          <Button t18n="common.retry" variant="outline" onPress={reload} />
        )}
        {asset === null && (
          <>
            <Text t18n="sampleAudio.missing" />
            {!cacheOnly && (
              <>
                <Text
                  t18n="sampleAudio.disclosure"
                  variant="caption"
                  tone="secondary"
                />
                <Button
                  t18n="sampleAudio.generate"
                  onPress={generate}
                  loading={generating}
                  disabled={savingVoice}
                  testID="sampleAudio.generate"
                />
              </>
            )}
          </>
        )}
        {asset && (
          <>
            <Text variant="caption" testID="sampleAudio.duration">{`${clock(
              position,
            )} / ${clock(duration ?? 0)}`}</Text>
            <View
              accessibilityRole="progressbar"
              accessibilityLabel={translate('sampleAudio.timeline')}
              accessibilityValue={{ min: 0, max: 100, now: progress }}
              style={styles.timeline}
            >
              <View style={styles.elapsed(progress)} />
            </View>
            <View style={styles.options}>
              <Button
                t18n={state?.playing ? 'sampleAudio.pause' : 'sampleAudio.play'}
                onPress={() => control(state?.playing ? 'pause' : 'play')}
                disabled={savingVoice}
                testID="sampleAudio.playPause"
              />
              <Button
                t18n="sampleAudio.rewind"
                variant="outline"
                disabled={!state}
                onPress={() => control('seek', 0)}
                testID="sampleAudio.rewind"
              />
              <Button
                t18n="sampleAudio.forward"
                variant="outline"
                disabled={!state}
                onPress={() => control('seek', position + 5000)}
                testID="sampleAudio.forward"
              />
              <Button
                t18n="sampleAudio.loop"
                variant={state?.looping ? 'secondary' : 'outline'}
                selected={state?.looping === true}
                disabled={!state}
                onPress={() => control('loop', state?.looping ? 0 : 1)}
                testID="sampleAudio.loop"
              />
            </View>
            <Text t18n="sampleAudio.speed" variant="label" />
            <View style={styles.options}>
              {[0.75, 1, 1.25].map(speed => (
                <Button
                  key={speed}
                  text={`${speed}×`}
                  variant={
                    (state?.speed ?? 1) === speed ? 'secondary' : 'outline'
                  }
                  selected={(state?.speed ?? 1) === speed}
                  onPress={() => control('speed', speed)}
                  testID={`sampleAudio.speed.${speed}`}
                />
              ))}
            </View>
          </>
        )}
        {error && (
          <Text tone="error" accessibilityRole="alert">
            {translate(
              error.code === 'ai'
                ? studyAiErrorKey(error.reason)
                : errorKeys[error.code],
            )}
          </Text>
        )}
      </Block>
    </Card>
  );
}
