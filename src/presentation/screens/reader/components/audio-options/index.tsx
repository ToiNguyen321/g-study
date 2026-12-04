import { useEffect, useState } from 'react';

import type {
  SampleAudioProvider,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { useOfflineTts } from '@/presentation/hooks/use-offline-tts';

const providers = ['gemini', 'kitten'] as const;

/** Keeps the choice in the sheet until the user opens a listening mode or closes after selecting. */
export function ReaderAudioOptions({
  initialProvider,
  source,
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
  const tts = useOfflineTts();
  const [choice, setChoice] = useState(initialProvider);
  const [suggestion, setSuggestion] = useState<SampleAudioProvider>();
  const provider = choice ?? suggestion;

  useEffect(() => {
    if (choice) return;
    let active = true;
    async function preferSavedAudio() {
      const config = await tts.settingsFor(source);
      if (!active) return;
      if (config.kind === 'right' && config.value) {
        const cached = await tts.readSentence(source, config.value);
        if (active && cached.kind === 'right' && cached.value) {
          setSuggestion('kitten');
          return;
        }
      }
      if (active) setSuggestion('gemini');
    }
    preferSavedAudio().catch(() => {
      if (active) setSuggestion('gemini');
    });
    return () => {
      active = false;
    };
  }, [choice, source, tts]);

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
            onPress={() => {
              setChoice(option);
              onSelectProvider?.(option);
            }}
            testID={`reader.audio.provider.${option}`}
          />
        ))}
      </Block>
      <Block gap="xs">
        <Button
          t18n="sampleAudio.title"
          variant="outline"
          icon={<Icon name="volume" size="sm" tone="action" />}
          disabled={!provider}
          onPress={() => provider && onSentence(provider)}
          testID="reader.audio.sentence.open"
        />
        <Button
          t18n="reader.audio.material.title"
          variant="outline"
          icon={<Icon name="listening" size="sm" tone="action" />}
          disabled={!provider}
          onPress={() => provider && onArticle(provider)}
          testID="reader.audio.material.open"
        />
      </Block>
    </Block>
  );
}
