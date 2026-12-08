import { DownloadProgressIndicator } from '@/presentation/components/download-progress';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

import { usePronunciationModels } from './hook';

/** One resource card, composed from existing primitives. This screen never loads
 * a learner recording or treats a downloaded model as quality approval.
 */
export function OfflinePronunciationScreen() {
  const model = usePronunciationModels();
  return (
    <>
      <Header titleKey="pronunciation.modelsTitle" onBack={model.back} />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="pronunciation.models"
      >
        <Card>
          <Block gap="md">
            <Text t18n="pronunciation.modelsDescription" />
            {model.qaPreview && (
              <Text
                t18n="pronunciation.qaPreview"
                variant="bodySmall"
                tone="secondary"
              />
            )}
            {model.preparing ? (
              <Text
                t18n="pronunciation.error.packPreparing"
                testID="pronunciation.preparing"
              />
            ) : !model.status ? (
              <Loading />
            ) : model.phase ? null : (
              <Text
                t18n={
                  model.status.resource === 'ready'
                    ? 'pronunciation.ready'
                    : 'pronunciation.error.modelMissing'
                }
              />
            )}
            {model.bytes !== null && (
              <Text variant="caption" tone="secondary">{`${(
                model.bytes /
                1024 /
                1024
              ).toFixed(1)} MiB`}</Text>
            )}
            {!model.preparing &&
              model.status?.supported &&
              model.status.resource !== 'ready' && (
                <Button
                  t18n="pronunciation.download"
                  onPress={model.download}
                  disabled={model.busy}
                  loading={model.busy}
                  testID="pronunciation.download"
                />
              )}
            {model.status?.resource === 'ready' && (
              <Button
                t18n="pronunciation.remove"
                onPress={model.remove}
                disabled={model.busy}
                variant="outline"
                testID="pronunciation.remove"
              />
            )}
            {model.phase &&
              (model.phase === 'downloading' ? (
                <Text
                  t18n="pronunciation.modelsDownloading"
                  tone="secondary"
                  testID="pronunciation.models.phase"
                />
              ) : (
                <Loading
                  labelKey={
                    model.phase === 'verifying'
                      ? 'pronunciation.modelsVerifying'
                      : model.phase === 'removing'
                      ? 'pronunciation.modelsRemoving'
                      : 'pronunciation.modelsInstalling'
                  }
                  testID="pronunciation.models.phase"
                />
              ))}
            {model.phase === 'downloading' && (
              <DownloadProgressIndicator
                progress={model.progress}
                testID="pronunciation.downloadProgress"
              />
            )}
            {model.canCancel && (
              <Button
                t18n="common.cancel"
                onPress={model.cancel}
                variant="outline"
              />
            )}
            {model.error && (
              <Block gap="sm">
                <Text
                  t18n={model.error}
                  tone="error"
                  accessibilityRole="alert"
                />
                <Button
                  t18n="common.retry"
                  onPress={model.retry}
                  variant="outline"
                />
              </Block>
            )}
            <Text
              t18n="pronunciation.modelsHistoryNotice"
              tone="secondary"
              variant="bodySmall"
            />
          </Block>
        </Card>
      </ScreenWrapper>
    </>
  );
}
