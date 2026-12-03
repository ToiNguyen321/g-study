import { useIsFocused } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import type { ComponentProps } from 'react';

import type { OfflineConfig } from '@/domain/entities/audio/offline-tts';
import type {
  AudioResult,
  SampleAudioProvider,
} from '@/domain/entities/audio/sample-audio';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Loading } from '@/presentation/components/loading';
import { MaterialAudio } from '@/presentation/components/material-audio';
import { Text } from '@/presentation/components/text';
import { useOfflineTts } from '@/presentation/hooks/use-offline-tts';
import { offlineTtsErrorKey } from '@/presentation/utils/offline-tts-error';

type Props = Omit<ComponentProps<typeof MaterialAudio>, 'offlineConfig'> & {
  provider: SampleAudioProvider;
};

/** Resolves the current offline configuration so both providers can play inside Reader. */
export function ReaderArticleAudio({ provider, ...props }: Props) {
  return provider === 'kitten' ? (
    <KittenArticleAudio {...props} />
  ) : (
    <MaterialAudio {...props} embedded />
  );
}

function KittenArticleAudio(props: Omit<Props, 'provider'>) {
  const { id, contentVersion } = props.document;
  const tts = useOfflineTts();
  const focused = useIsFocused();
  const [selection, setSelection] =
    useState<AudioResult<OfflineConfig | null>>();
  useEffect(() => {
    if (!focused) return;
    let current = true;
    tts.settingsFor({ materialId: id, contentVersion }).then(result => {
      if (current) setSelection(result);
    });
    return () => {
      current = false;
    };
  }, [tts, id, contentVersion, focused]);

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
    <Card testID="reader.audio.material.panel">
      <Block gap="sm">
        <Text t18n="reader.audio.provider.kitten" variant="label" />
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
              <Button
                t18n="offlineTts.lesson"
                onPress={props.onPrepareOffline}
                testID="reader.audio.material.offlineSetup"
              />
            )}
          </>
        )}
        {props.onClose && (
          <Button
            t18n="common.dismiss"
            variant="ghost"
            onPress={props.onClose}
          />
        )}
        {props.headerActions}
      </Block>
    </Card>
  );
}
