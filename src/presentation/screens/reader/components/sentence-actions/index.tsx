import { View } from 'react-native';
import type { TranslationKey } from '@/locales/i18n';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** A text action owns its row; the three icon actions never wrap independently. */
export function ReaderSentenceActions({
  translation,
  disabled,
  listen,
  audioOptions,
  more,
  status,
}: {
  translation?: {
    label: TranslationKey;
    loading: boolean;
    disabled: boolean;
    run: () => void;
  };
  disabled: boolean;
  listen: () => void;
  audioOptions: () => void;
  more: () => void;
  status: string;
}) {
  return (
    <View style={styles.container} testID="reader.sentenceActions">
      {translation && (
        <Button
          t18n={translation.label}
          icon={<Icon name="translate" size="sm" tone="action" />}
          align="left"
          variant="ghost"
          loading={translation.loading}
          disabled={translation.disabled}
          onPress={translation.run}
          testID="reader.translation.action"
        />
      )}
      <View style={styles.icons} testID="reader.sentenceActions.icons">
        <IconButton
          icon="volume"
          labelKey="sampleAudio.title"
          onPress={listen}
          disabled={disabled}
          testID="reader.audio.quick"
        />
        <IconButton
          icon="listening"
          labelKey="reader.audio.options"
          onPress={audioOptions}
          disabled={disabled}
          testID="reader.audio.open"
        />
        <IconButton
          icon="more"
          labelKey="reader.sentenceTools"
          onPress={more}
          disabled={disabled}
          testID="reader.sentenceTools.open"
        />
      </View>
      {!!status && (
        <Text
          variant="caption"
          tone="secondary"
          testID="reader.vocabulary.status"
        >
          {status}
        </Text>
      )}
    </View>
  );
}
