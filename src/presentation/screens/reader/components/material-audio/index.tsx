import { View } from 'react-native';

import { translate } from '@/locales/i18n';
import { chunkSpeechText } from '@/domain/use-cases/audio/chunk-text';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import { studyAiErrorKey } from '@/presentation/utils/study-ai-error';

import { useMaterialAudio } from './hook';
import type { MaterialAudioDocument } from './hook';
import { styles } from './styles';

const speeds = [0.75, 1, 1.25] as const;

export function MaterialAudio({
  document,
  onClose,
}: {
  document: MaterialAudioDocument;
  onClose: () => void;
}) {
  const { progress, complete, error, speed, setSpeed, busy, run, stop } =
    useMaterialAudio(document);
  const total = document.segments.reduce(
    (count, segment) => count + chunkSpeechText(segment.text).length,
    0,
  );

  return (
    <Card testID="reader.audio.material.panel">
      <Block gap="sm">
        <Text t18n="reader.audio.material.title" variant="label" />
        {progress && (
          <Text
            accessibilityLiveRegion="polite"
            testID="reader.audio.material.progress"
          >{`${translate(
            progress.preparing
              ? 'reader.audio.material.preparing'
              : 'reader.audio.material.playing',
          )} ${progress.index + 1}/${progress.total}`}</Text>
        )}
        {complete && (
          <Text testID="reader.audio.material.complete" tone="secondary">
            {complete.played === 0
              ? translate('reader.audio.material.empty')
              : `${translate('reader.audio.material.completed')} ${
                  complete.played
                }/${total} · ${translate('reader.audio.material.skipped')} ${
                  complete.skipped
                }`}
          </Text>
        )}
        {error && (
          <Text
            accessibilityRole="alert"
            tone="error"
            t18n={
              error.code === 'ai'
                ? studyAiErrorKey(error.reason)
                : error.code === 'cancelled'
                ? 'sampleAudio.cancelled'
                : 'sampleAudio.unavailable'
            }
          />
        )}
        {busy ? (
          <Button
            t18n="reader.audio.material.stop"
            onPress={stop}
            testID="reader.audio.material.stop"
          />
        ) : (
          <Block gap="sm">
            <Text t18n="sampleAudio.speed" variant="caption" />
            <View style={styles.speedOptions}>
              {speeds.map(value => (
                <Button
                  key={value}
                  text={`${value}×`}
                  selected={speed === value}
                  variant={speed === value ? 'secondary' : 'outline'}
                  onPress={() => setSpeed(value)}
                />
              ))}
            </View>
            <Button
              t18n="reader.audio.material.cached"
              onPress={() => run(false)}
              testID="reader.audio.material.cached"
            />
            <Text
              t18n="reader.audio.material.disclosure"
              tone="secondary"
              variant="caption"
            />
            <Button
              t18n="reader.audio.material.generate"
              variant="outline"
              onPress={() => run(true)}
              testID="reader.audio.material.generate"
            />
          </Block>
        )}
        <Button
          t18n="common.dismiss"
          variant="ghost"
          onPress={onClose}
          testID="reader.audio.material.close"
        />
      </Block>
    </Card>
  );
}
