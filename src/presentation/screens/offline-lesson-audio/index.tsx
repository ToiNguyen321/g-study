import { useNavigation } from '@react-navigation/native';
import type { StaticScreenProps } from '@react-navigation/native';

import {
  offlineVoicePreviewText,
  offlineVoices,
} from '@/domain/entities/audio/offline-tts';
import type { OfflineJobState } from '@/domain/entities/audio/offline-tts';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { MaterialAudio } from '@/presentation/components/material-audio';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useOfflineClip } from '@/presentation/hooks/use-offline-clip';
import { offlineModelLabels } from '@/presentation/utils/offline-model-label';
import { offlineTtsErrorKey } from '@/presentation/utils/offline-tts-error';

import { useOfflineLessonAudio } from './hook';

type Route = StaticScreenProps<{ materialId: string }>;
const jobLabels = {
  queued: 'offlineTts.job.queued',
  running: 'offlineTts.job.running',
  paused: 'offlineTts.job.paused',
  cancelled: 'offlineTts.job.cancelled',
  interrupted: 'offlineTts.job.interrupted',
  failed: 'offlineTts.job.failed',
  completed: 'offlineTts.job.completed',
} satisfies Record<OfflineJobState, TranslationKey>;

export function OfflineLessonAudioScreen({ route }: Route) {
  const navigation = useNavigation();
  const { showBottomSheet, showPopup } = useOverlays();
  const model = useOfflineLessonAudio(route.params.materialId);
  const preview = useOfflineClip();
  const { document, config, sources, ready, job, busy, progress } = model;
  const catalog = model.models.filter(entry => entry.installed);
  const activeName = config ? offlineModelLabels[config.model] : undefined;
  const readyCount = ready ?? 0;
  const canGenerate = catalog.some(item => item.id === config?.model);
  const openModels = () =>
    navigation.navigate('OfflineVoice', { section: 'models' });

  function chooseModel() {
    showPopup(
      ({ dismiss }) => (
        <Block gap="xs">
          {catalog.map(item => (
            <Button
              key={item.id}
              text={offlineModelLabels[item.id]}
              selected={config?.model === item.id}
              variant={config?.model === item.id ? 'secondary' : 'outline'}
              onPress={() => {
                preview.stop();
                model.selectConfig({
                  model: item.id,
                  voice: config?.voice ?? model.settings?.voice ?? 'Jasper',
                });
                dismiss();
              }}
            />
          ))}
          <Button
            t18n="offlineTts.manageModels"
            onPress={() => {
              dismiss();
              openModels();
            }}
          />
        </Block>
      ),
      { titleKey: 'offlineTts.models', scroll: true },
    );
  }

  function chooseVoice() {
    if (!config) return;
    showPopup(
      ({ dismiss }) => (
        <Block gap="xs">
          {offlineVoices.map(voice => (
            <Button
              key={voice}
              text={voice}
              selected={config.voice === voice}
              variant={config.voice === voice ? 'secondary' : 'outline'}
              onPress={() => {
                preview.stop();
                model.selectConfig({ ...config, voice });
                dismiss();
              }}
            />
          ))}
        </Block>
      ),
      { titleKey: 'offlineTts.voices', scroll: true },
    );
  }

  function confirmGenerate() {
    if (!document || !config || ready === null) return;
    const count = sources.reduce(
      (total, source) => total + source.text.length,
      0,
    );
    showBottomSheet(
      ({ dismiss }) => (
        <Block gap="sm" testID="offlineTts.generate.sheet">
          <Text variant="cardTitle">{document.title}</Text>
          <Text>{`${count} ${translate('offlineTts.characters')} · ${
            sources.length
          } ${translate('reader.translateAllCount')}`}</Text>
          <Text>{`${activeName} · ${config.voice}`}</Text>
          <Text>{`${translate('offlineTts.missing')} ${
            sources.length - ready
          }`}</Text>
          <Text
            variant="caption"
            tone="secondary"
            t18n="offlineTts.localDisclosure"
          />
          <Button
            t18n="offlineTts.generate"
            onPress={() => {
              dismiss();
              model.run();
            }}
          />
        </Block>
      ),
      { titleKey: 'offlineTts.lesson', scroll: true },
    );
  }

  return (
    <>
      <Header
        titleKey="offlineTts.lesson"
        onBack={navigation.goBack}
        testID="offlineTts.lesson.header"
      />
      <ScreenWrapper scroll safeAreaEdges={['left', 'right', 'bottom']}>
        <Block gap="md" testID="offlineTts.lesson.root">
          {model.error && (
            <Block gap="xs">
              <Text
                t18n={offlineTtsErrorKey(model.error)}
                tone="error"
                accessibilityRole="alert"
              />
              <Button
                t18n="common.retry"
                variant="outline"
                onPress={model.reload}
              />
            </Block>
          )}
          {preview.error && (
            <Text
              t18n={offlineTtsErrorKey(preview.error)}
              tone="error"
              accessibilityRole="alert"
            />
          )}
          {!document ? (
            !model.error && <Loading />
          ) : (
            <Card>
              <Block gap="sm">
                <Text variant="sectionTitle">{document.title}</Text>
                <Button
                  t18n="offlineTts.models"
                  variant="outline"
                  disabled={busy}
                  onPress={chooseModel}
                />
                <Button
                  t18n="offlineTts.voices"
                  variant="outline"
                  disabled={busy || !config}
                  onPress={chooseVoice}
                />
                {config && (
                  <Text tone="secondary">{`${activeName} · ${config.voice}`}</Text>
                )}
                {config && canGenerate && (
                  <Button
                    t18n={
                      preview.playback?.status === 'playing'
                        ? 'offlineTts.stop'
                        : 'offlineTts.preview'
                    }
                    loading={preview.playback?.status === 'preparing'}
                    variant="outline"
                    onPress={() =>
                      preview.play(
                        {
                          kind: 'preview',
                          ref: config.voice,
                          text: offlineVoicePreviewText,
                        },
                        config,
                      )
                    }
                    testID="offlineTts.lesson.preview"
                  />
                )}
                {job && <Text t18n={jobLabels[job.state]} />}
                {ready !== null && (
                  <Text
                    accessibilityLiveRegion="polite"
                    testID="offlineTts.progress"
                  >
                    {`${readyCount}/${sources.length} ${translate(
                      'offlineTts.readySentences',
                    )}`}
                  </Text>
                )}
                {busy && (
                  <Text tone="secondary" testID="offlineTts.generatingSentence">
                    {progress?.currentIndex !== undefined
                      ? `${translate('offlineTts.generatingSentence')} ${
                          progress.currentIndex + 1
                        }`
                      : translate('offlineTts.checking')}
                  </Text>
                )}
                {model.stopping && <Text t18n="offlineTts.stopping" />}
                {busy ? (
                  <>
                    <Button
                      t18n="offlineTts.pause"
                      variant="outline"
                      disabled={!!model.stopping}
                      onPress={() => model.stop('paused')}
                    />
                    <Button
                      t18n="offlineTts.cancel"
                      variant="outline"
                      disabled={!!model.stopping}
                      onPress={() => model.stop('cancelled')}
                    />
                  </>
                ) : (
                  config &&
                  sources.length > 0 &&
                  readyCount < sources.length && (
                    <>
                      <Button
                        t18n={
                          job?.state === 'paused' ||
                          job?.state === 'interrupted'
                            ? 'offlineTts.resume'
                            : 'offlineTts.generate'
                        }
                        disabled={ready === null || !canGenerate}
                        onPress={confirmGenerate}
                      />
                      {(job?.state === 'paused' ||
                        job?.state === 'interrupted') && (
                        <Button
                          t18n="offlineTts.cancel"
                          variant="outline"
                          onPress={() => model.stop('cancelled')}
                        />
                      )}
                    </>
                  )
                )}
                {!canGenerate && (
                  <Button
                    t18n="offlineTts.manageModels"
                    variant="outline"
                    disabled={busy}
                    onPress={openModels}
                  />
                )}
                {!busy &&
                  config &&
                  !job &&
                  sources.length > 0 &&
                  ready === sources.length && (
                    <Button
                      t18n="offlineTts.useCached"
                      onPress={() => model.run(true)}
                    />
                  )}
              </Block>
            </Card>
          )}
          {document && config && readyCount > 0 && (
            <MaterialAudio
              key={`${config.model}:${config.voice}`}
              document={document}
              offlineConfig={config}
            />
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
