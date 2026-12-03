import { View } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { loadGeminiVoicePreview } from '@/di/sample-audio';
import {
  sampleAudioVoicePreviewText,
  sampleAudioVoices,
} from '@/domain/entities/audio/sample-audio';
import type { SampleAudioVoice } from '@/domain/entities/audio/sample-audio';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { useOfflineClip } from '@/presentation/hooks/use-offline-clip';
import { offlineTtsErrorKey } from '@/presentation/utils/offline-tts-error';

import { styles } from './styles';

/** Lets users compare voices with the same cached sample before choosing a setting. */
export function GeminiVoicePicker({
  voice,
  onSelect,
  disabled,
  testIDPrefix,
  previewEnabled = true,
}: {
  voice: string;
  onSelect: (voice: SampleAudioVoice) => void;
  disabled: boolean;
  testIDPrefix: string;
  previewEnabled?: boolean;
}) {
  const { profile, languageProfile } = useLocalWorkspace();
  const preview = useOfflineClip();
  const preparing = preview.playback?.status === 'preparing';

  return (
    <Block gap="xs">
      {previewEnabled && (
        <>
          <Text variant="bodySmall" tone="secondary">
            {sampleAudioVoicePreviewText}
          </Text>
          <Text
            t18n="sampleAudio.voice.previewDisclosure"
            variant="caption"
            tone="secondary"
          />
        </>
      )}
      {sampleAudioVoices.map(option => {
        const preparingVoice = preparing && preview.playback?.key === option;
        const playingVoice =
          preview.playback?.status === 'playing' &&
          preview.playback.key === option;
        return (
          <View key={option} style={styles.row}>
            <Button
              t18n={`sampleAudio.voice.${option}`}
              selected={voice === option}
              variant={voice === option ? 'secondary' : 'outline'}
              disabled={disabled}
              onPress={() => {
                preview.stop();
                onSelect(option);
              }}
              testID={`${testIDPrefix}.${option}`}
            />
            {previewEnabled && (
              <Button
                iconOnly
                t18n={
                  playingVoice
                    ? 'sampleAudio.voice.previewStop'
                    : `sampleAudio.voice.preview.${option}`
                }
                variant="ghost"
                icon={<Icon name={playingVoice ? 'close' : 'volume'} />}
                loading={preparingVoice}
                disabled={disabled || preparing}
                onPress={() =>
                  preview.playAsset(option, signal =>
                    loadGeminiVoicePreview(
                      {
                        ownerId: profile.id,
                        languageProfileId: languageProfile.id,
                      },
                      option,
                      signal,
                    ),
                  )
                }
                testID={`${testIDPrefix}.preview.${option}`}
              />
            )}
          </View>
        );
      })}
      {preview.error && (
        <Text
          accessibilityRole="alert"
          tone="error"
          t18n={offlineTtsErrorKey(preview.error)}
        />
      )}
    </Block>
  );
}
