import { useState } from 'react';

import type { SampleAudioProvider } from '@/domain/entities/audio/sample-audio';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

const providers = ['gemini', 'kitten'] as const;

/** Keeps the choice in the sheet until the user opens a listening mode. */
export function ReaderAudioOptions({
  initialProvider,
  onSentence,
  onArticle,
}: {
  initialProvider: SampleAudioProvider;
  onSentence: (provider: SampleAudioProvider) => void;
  onArticle: (provider: SampleAudioProvider) => void;
}) {
  const [provider, setProvider] = useState(initialProvider);

  return (
    <Block gap="md">
      <Block gap="xs">
        <Text t18n="reader.audio.provider.title" variant="label" />
        {providers.map(option => (
          <Button
            key={option}
            t18n={`reader.audio.provider.${option}`}
            variant={provider === option ? 'secondary' : 'outline'}
            selected={provider === option}
            onPress={() => setProvider(option)}
            testID={`reader.audio.provider.${option}`}
          />
        ))}
      </Block>
      <Block gap="xs">
        <Button
          t18n="sampleAudio.title"
          variant="outline"
          icon={<Icon name="volume" size="sm" tone="action" />}
          onPress={() => onSentence(provider)}
          testID="reader.audio.sentence.open"
        />
        <Button
          t18n="reader.audio.material.title"
          variant="outline"
          icon={<Icon name="listening" size="sm" tone="action" />}
          onPress={() => onArticle(provider)}
          testID="reader.audio.material.open"
        />
      </Block>
    </Block>
  );
}
