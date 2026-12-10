import { View } from 'react-native';
import { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { StaticScreenProps } from '@react-navigation/native';

import {
  offlineVoicePreviewText,
  offlineVoices,
} from '@/domain/entities/audio/offline-tts';
import type { OfflineVoiceId } from '@/domain/entities/audio/offline-tts';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useOfflineClip } from '@/presentation/hooks/use-offline-clip';
import { offlineModelLabels } from '@/presentation/utils/offline-model-label';
import { offlineTtsErrorKey } from '@/presentation/utils/offline-tts-error';

import { useOfflineVoice } from './hook';
import { styles } from './styles';

type Section = 'models' | 'voices' | 'storage';
type Route = StaticScreenProps<{ section?: Section } | undefined>;
const sections = {
  models: 'offlineTts.models',
  voices: 'offlineTts.voices',
  storage: 'offlineTts.storage',
} satisfies Record<Section, TranslationKey>;

function sizeLabel(bytes: number) {
  return bytes < 1_000_000
    ? `${Math.ceil(bytes / 1_000)} kB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export function OfflineVoiceScreen({ route }: Route) {
  const navigation = useNavigation();
  const { showPopup } = useOverlays();
  const model = useOfflineVoice();
  const preview = useOfflineClip();
  const [section, setSection] = useState<Section>(
    route.params?.section ?? 'models',
  );
  const [voiceDraft, setVoiceDraft] = useState<OfflineVoiceId>('Jasper');
  const savedVoice = model.settings?.voice;
  useEffect(() => {
    if (savedVoice) setVoiceDraft(savedVoice);
  }, [savedVoice]);

  function confirm(
    title: TranslationKey,
    detail: string,
    action: () => void,
    destructive = false,
  ) {
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Text>{detail}</Text>
          <Button
            t18n={title}
            testID="offlineTts.confirm"
            variant={destructive ? 'destructive' : 'primary'}
            onPress={() => {
              dismiss();
              action();
            }}
          />
        </Block>
      ),
      { titleKey: title },
    );
  }

  const activeModel = model.models?.find(
    item => item.id === model.settings?.model,
  );
  const busy = model.busy !== null;
  const error = model.error ?? preview.error;
  const totalModelBytes =
    model.models &&
    model.models.reduce(
      (total, item) => total + item.modelBytes + item.phonemizerBytes,
      0,
    );

  return (
    <>
      <Header
        titleKey="offlineTts.settings"
        onBack={navigation.goBack}
        testID="offlineTts.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="offlineTts.screen"
        footer={
          model.downloadModel ? (
            <Block gap="xs">
              <Text tone="secondary">
                {offlineModelLabels[model.downloadModel]}
              </Text>
              <Button
                t18n={
                  model.cancellingDownload
                    ? 'offlineTts.cancellingDownload'
                    : 'offlineTts.cancelDownload'
                }
                variant="outline"
                disabled={model.cancellingDownload}
                onPress={model.cancelDownload}
                testID={`offlineTts.cancelDownload.${model.downloadModel}`}
              />
            </Block>
          ) : (
            section === 'voices' && (
              <Button
                t18n="offlineTts.saveVoice"
                disabled={busy || !model.settings || savedVoice === voiceDraft}
                onPress={() => model.saveVoice(voiceDraft)}
              />
            )
          )
        }
      >
        <Block gap="md" testID="offlineTts.settings.root">
          <Card>
            <Block gap="xs">
              <Text variant="sectionTitle" t18n="offlineTts.settings" />
              <Text
                t18n={
                  model.settings === null
                    ? 'offlineTts.checking'
                    : activeModel?.installed
                    ? 'offlineTts.installed'
                    : 'offlineTts.noModel'
                }
                tone="secondary"
              />
              {activeModel && model.settings && (
                <Text>{`${offlineModelLabels[activeModel.id]} · ${
                  model.settings.voice
                }`}</Text>
              )}
              <Text
                t18n="offlineTts.localDisclosure"
                variant="caption"
                tone="secondary"
              />
            </Block>
          </Card>
          <View style={styles.tabs}>
            {(Object.keys(sections) as Section[]).map(value => (
              <View key={value} style={styles.tab}>
                <Button
                  t18n={sections[value]}
                  selected={section === value}
                  variant={section === value ? 'secondary' : 'outline'}
                  onPress={() => {
                    preview.stop();
                    setSection(value);
                  }}
                  testID={`offlineTts.section.${value}`}
                />
              </View>
            ))}
          </View>
          {error && (
            <Block gap="xs">
              <Text
                tone="error"
                accessibilityRole="alert"
                t18n={offlineTtsErrorKey(error)}
              />
              <Button
                t18n="common.retry"
                variant="outline"
                onPress={model.reload}
              />
            </Block>
          )}
          {section === 'models' &&
            (model.models
              ? model.models.map(item => {
                  const active = item.id === model.settings?.model;
                  return (
                    <Card key={item.id} testID={`offlineTts.model.${item.id}`}>
                      <Block gap="sm">
                        <Text variant="cardTitle">
                          {offlineModelLabels[item.id]}
                        </Text>
                        <Text tone="secondary">
                          {`${
                            item.installed
                              ? sizeLabel(item.modelBytes)
                              : `~${sizeLabel(item.downloadBytes)}`
                          } · ${translate(
                            active
                              ? 'offlineTts.active'
                              : item.installed
                              ? 'offlineTts.installed'
                              : 'offlineTts.noModel',
                          )}`}
                        </Text>
                        {model.busy === item.id &&
                          (model.progress ? (
                            <Text accessibilityLiveRegion="polite">
                              {`${sizeLabel(model.progress.bytesWritten)}${
                                model.progress.totalBytes
                                  ? ` / ${sizeLabel(model.progress.totalBytes)}`
                                  : ''
                              }`}
                            </Text>
                          ) : (
                            <Loading />
                          ))}
                        {!item.installed ? (
                          <Button
                            t18n="offlineTts.download"
                            testID={`offlineTts.download.${item.id}`}
                            disabled={busy}
                            onPress={() =>
                              confirm(
                                'offlineTts.download',
                                `${translate(
                                  'offlineTts.downloadConfirm',
                                )} ~${sizeLabel(item.downloadBytes)}`,
                                () =>
                                  model.install(item.id, item.modelBytes > 0),
                              )
                            }
                          />
                        ) : (
                          <>
                            {!active && (
                              <Button
                                t18n="offlineTts.activate"
                                disabled={busy}
                                onPress={() => model.activate(item.id)}
                              />
                            )}
                            <Button
                              t18n="offlineTts.repair"
                              variant="outline"
                              disabled={busy}
                              onPress={() =>
                                confirm(
                                  'offlineTts.repair',
                                  translate('offlineTts.downloadConfirm'),
                                  () => model.install(item.id, true),
                                )
                              }
                            />
                            {!active && (
                              <Button
                                t18n="offlineTts.removeModel"
                                variant="destructive"
                                disabled={busy}
                                onPress={() =>
                                  confirm(
                                    'offlineTts.removeModel',
                                    translate('offlineTts.removeModelConfirm'),
                                    () => model.remove(item.id),
                                    true,
                                  )
                                }
                              />
                            )}
                          </>
                        )}
                      </Block>
                    </Card>
                  );
                })
              : !error && <Loading />)}
          {section === 'voices' && (
            <>
              <Text tone="secondary">{offlineVoicePreviewText}</Text>
              {offlineVoices.map(voice => {
                const state =
                  preview.playback?.key === `preview:${voice}`
                    ? preview.playback.status
                    : null;
                return (
                  <Card key={voice}>
                    <Block gap="xs">
                      <Button
                        text={voice}
                        selected={voiceDraft === voice}
                        variant={voiceDraft === voice ? 'secondary' : 'outline'}
                        onPress={() => setVoiceDraft(voice)}
                      />
                      <Button
                        t18n={
                          state === 'playing'
                            ? 'offlineTts.stop'
                            : 'offlineTts.preview'
                        }
                        variant="outline"
                        loading={state === 'preparing'}
                        disabled={busy || !activeModel?.installed}
                        onPress={() =>
                          activeModel &&
                          preview.play(
                            {
                              kind: 'preview',
                              ref: voice,
                              text: offlineVoicePreviewText,
                            },
                            { model: activeModel.id, voice },
                          )
                        }
                        testID={`offlineTts.preview.${voice}`}
                      />
                    </Block>
                  </Card>
                );
              })}
            </>
          )}
          {section === 'storage' && (
            <Block gap="sm">
              {totalModelBytes !== null && (
                <Text>{`${translate('offlineTts.models')} · ${sizeLabel(
                  totalModelBytes,
                )}`}</Text>
              )}
              {model.audioBytes !== null && (
                <Text>{`${translate('offlineTts.audioBytes')} · ${sizeLabel(
                  model.audioBytes,
                )}`}</Text>
              )}
              {model.lessons?.map(lesson => (
                <Card key={lesson.id}>
                  <Block gap="xs">
                    <Text variant="cardTitle">{lesson.title}</Text>
                    <Text tone="secondary">{`${lesson.sentences} ${translate(
                      'reader.translateAllCount',
                    )} · ${sizeLabel(lesson.bytes)} ${translate(
                      'offlineTts.reclaimable',
                    )}`}</Text>
                    <Button
                      t18n="offlineTts.removeAudio"
                      variant="destructive"
                      disabled={busy}
                      onPress={() =>
                        confirm(
                          'offlineTts.removeAudio',
                          lesson.title,
                          () => model.deleteLesson(lesson.id),
                          true,
                        )
                      }
                    />
                  </Block>
                </Card>
              ))}
              <Button
                t18n="offlineTts.clean"
                variant="outline"
                disabled={busy}
                onPress={() =>
                  confirm(
                    'offlineTts.clean',
                    translate('offlineTts.cleanConfirm'),
                    model.clean,
                    true,
                  )
                }
              />
            </Block>
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
