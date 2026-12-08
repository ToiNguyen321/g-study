import { View } from 'react-native';

import type {
  SampleAudioProvider,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';

import { styles } from './styles';

/** Keeps the choice in the sheet until the user opens a listening mode or closes after selecting. */
export function ReaderAudioOptions({
  onSentence,
  onArticle,
}: {
  initialProvider?: SampleAudioProvider;
  source: SampleAudioSource;
  onSelectProvider?: (provider: SampleAudioProvider) => void;
  onSentence: (provider: SampleAudioProvider) => void;
  onArticle: (provider: SampleAudioProvider) => void;
}) {
  const provider = 'kitten';

  return (
    <Block gap="md">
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
