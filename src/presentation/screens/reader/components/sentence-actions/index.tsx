import { View } from 'react-native';
import type { TranslationKey } from '@/locales/i18n';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Compact sentence toolbar; icons stay together and the text action flexes on narrow screens. */
export function ReaderSentenceActions({
  translation,
  disabled,
  listen,
  audioState,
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
  audioState: { loading: boolean; playing: boolean };
  more: () => void;
  status: string;
}) {
  return (
    <View style={styles.container} testID="reader.sentenceActions">
      <View style={styles.row}>
        {translation && (
          <View style={styles.translation}>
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
          </View>
        )}
        <View style={styles.icons} testID="reader.sentenceActions.icons">
          <Button
            iconOnly
            variant="ghost"
            icon={<Icon name={audioState.playing ? 'stop' : 'volume'} />}
            t18n={
              audioState.playing
                ? 'reader.audio.material.stop'
                : 'sampleAudio.title'
            }
            onPress={listen}
            loading={audioState.loading}
            disabled={disabled}
            testID="reader.audio.quick"
          />
          <IconButton
            icon="more"
            labelKey="reader.sentenceTools"
            onPress={more}
            disabled={disabled}
            testID="reader.sentenceTools.open"
          />
        </View>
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
