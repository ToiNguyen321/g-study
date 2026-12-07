import { useIsFocused } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import type { ComponentProps } from 'react';

import { View } from 'react-native';

import { isGeminiAvailable } from '@/app/feature-flags';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { composeSampleAudio } from '@/di/sample-audio';
import { sampleAudioDefaultVoice } from '@/domain/entities/audio/sample-audio';
import { planArticleSpeech } from '@/domain/use-cases/audio/chunk-text';
import type { OfflineConfig } from '@/domain/entities/audio/offline-tts';
import type {
  AudioResult,
  SampleAudioProvider,
} from '@/domain/entities/audio/sample-audio';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { IconButton } from '@/presentation/components/icon-button';
import { Loading } from '@/presentation/components/loading';
import { MaterialAudio } from '@/presentation/components/material-audio';
import { Text } from '@/presentation/components/text';
import { useOfflineTts } from '@/presentation/hooks/use-offline-tts';
import { offlineTtsErrorKey } from '@/presentation/utils/offline-tts-error';

import { styles } from './styles';

type Props = Omit<ComponentProps<typeof MaterialAudio>, 'offlineConfig'> & {
  provider: SampleAudioProvider;
};

/** Resolves the current offline configuration so both providers can play inside Reader. */
export function ReaderArticleAudio({ provider, ...props }: Props) {
  return !isGeminiAvailable() || provider === 'kitten' ? (
    <KittenArticleAudio {...props} />
  ) : (
    <MaterialAudio {...props} embedded />
  );
}

function KittenArticleAudio(props: Omit<Props, 'provider'>) {
  const { id, contentVersion, segments } = props.document;
  // Saving reading progress changes the Reader document object on each sentence.
  // Only content identity may reset provider resolution; resetting on progress
  // would unmount the player and abort the article after its first sentence.
  const audioDocument = useMemo(
    () => ({ id, contentVersion, segments }),
    [id, contentVersion, segments],
  );
  const tts = useOfflineTts();
  const focused = useIsFocused();
  const { profile, languageProfile } = useLocalWorkspace();
  const [useGeminiCache, setUseGeminiCache] = useState(false);
  const [selection, setSelection] =
    useState<AudioResult<OfflineConfig | null>>();
  useEffect(() => {
    if (!focused) return;
    let current = true;
    setSelection(undefined);
    setUseGeminiCache(false);
    async function resolveAudio() {
      const result = await tts.settingsFor({ materialId: id, contentVersion });
      const config = result.kind === 'right' ? result.value : null;
      const offline =
        isGeminiAvailable() && config
          ? await Promise.all(
              segments.map(segment =>
                tts.readSentence(
                  {
                    materialId: id,
                    contentVersion,
                    segmentId: segment.id,
                    text: segment.text,
                  },
                  config,
                ),
              ),
            )
          : [];
      // Prefer a complete offline article; a saved Gemini article remains playable
      // without installing a model or granting consent to synthesize it again.
      let cachedGemini = false;
      if (
        isGeminiAvailable() &&
        (!config || offline.some(clip => clip.kind === 'left' || !clip.value))
      ) {
        const { audio } = composeSampleAudio(
          { ownerId: profile.id, languageProfileId: languageProfile.id },
          languageProfile.locale,
          languageProfile.preferredVoice ?? sampleAudioDefaultVoice,
        );
        for (const { source, sentences } of planArticleSpeech(audioDocument)) {
          if (!current) return;
          const clip = await audio.read(source);
          if (clip.kind === 'right' && clip.value) {
            cachedGemini = true;
            break;
          }
          for (const sentence of sentences) {
            const saved = await audio.read(sentence);
            if (saved.kind === 'right' && saved.value) {
              cachedGemini = true;
              break;
            }
          }
          if (cachedGemini) break;
        }
      }
      if (current) {
        setUseGeminiCache(cachedGemini);
        setSelection(result);
      }
    }
    resolveAudio().catch(() => {
      if (current) setSelection({ kind: 'left', error: { code: 'storage' } });
    });
    return () => {
      current = false;
    };
  }, [
    tts,
    id,
    contentVersion,
    focused,
    audioDocument,
    segments,
    profile.id,
    languageProfile.id,
    languageProfile.locale,
    languageProfile.preferredVoice,
  ]);

  if (selection && useGeminiCache) {
    return <MaterialAudio {...props} embedded cacheOnly />;
  }

  const config = selection?.kind === 'right' ? selection.value : null;
  if (config) {
    return (
      <MaterialAudio
        key={`${config.model}:${config.voice}`}
        {...props}
        embedded
        offlineConfig={config}
      />
    );
  }
  return (
    <View testID="reader.audio.material.panel">
      <Block gap="sm">
        <View style={styles.header}>
          <View style={styles.title}>
            <Text t18n="reader.audio.provider.kitten" variant="label" />
          </View>
          <View style={styles.actions}>
            {props.headerActions}
            {props.onClose && (
              <IconButton
                icon="close"
                labelKey="common.dismiss"
                onPress={props.onClose}
                testID="reader.audio.material.close"
              />
            )}
          </View>
        </View>
        {!selection ? (
          <Loading />
        ) : (
          <>
            <Text
              tone="secondary"
              t18n={
                selection.kind === 'left'
                  ? offlineTtsErrorKey(selection.error)
                  : 'offlineTts.error.modelMissing'
              }
            />
            {props.onPrepareOffline && (
              <View style={styles.setup}>
                <Button
                  variant="secondary"
                  t18n="offlineTts.lesson"
                  onPress={props.onPrepareOffline}
                  testID="reader.audio.material.offlineSetup"
                />
              </View>
            )}
          </>
        )}
      </Block>
    </View>
  );
}
