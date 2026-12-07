import { useState } from 'react';
import { View } from 'react-native';

import { isGeminiAvailable } from '@/app/feature-flags';
import type {
  SampleAudioProvider,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

const providers = ['kitten', 'gemini'] as const;

/** Keeps the choice in the sheet until the user opens a listening mode or closes after selecting. */
export function ReaderAudioOptions({
  initialProvider,
  onSelectProvider,
  onSentence,
  onArticle,
}: {
  initialProvider?: SampleAudioProvider;
  source: SampleAudioSource;
  onSelectProvider?: (provider: SampleAudioProvider) => void;
  onSentence: (provider: SampleAudioProvider) => void;
  onArticle: (provider: SampleAudioProvider) => void;
}) {
  const [provider, setChoice] = useState<SampleAudioProvider>(
    isGeminiAvailable() ? initialProvider ?? 'kitten' : 'kitten',
  );

  return (
    <Block gap="md">
      {isGeminiAvailable() && (
        <Block gap="xs">
          <Text t18n="reader.audio.provider.title" variant="label" />
          <View style={styles.row}>
            {providers.map(option => (
              <View key={option} style={styles.option}>
                <Button
                  t18n={`reader.audio.provider.${option}.short`}
                  variant={provider === option ? 'secondary' : 'outline'}
                  selected={provider === option}
                  onPress={() => {
                    setChoice(option);
                    onSelectProvider?.(option);
                  }}
                  testID={`reader.audio.provider.${option}`}
                />
              </View>
            ))}
          </View>
          <Text
            t18n={`reader.audio.provider.${provider}`}
            tone="secondary"
            variant="caption"
          />
        </Block>
      )}
      <View style={styles.row}>
        <View style={styles.option}>
          <Button
            t18n="sampleAudio.title"
            variant="outline"
            icon={<Icon name="volume" size="sm" tone="action" />}
            disabled={!provider}
            onPress={() => provider && onSentence(provider)}
            testID="reader.audio.sentence.open"
          />
        </View>
        <View style={styles.option}>
          <Button
            t18n="reader.audio.material.title"
            variant="outline"
            icon={<Icon name="listening" size="sm" tone="action" />}
            disabled={!provider}
            onPress={() => provider && onArticle(provider)}
            testID="reader.audio.material.open"
          />
        </View>
      </View>
    </Block>
  );
}
