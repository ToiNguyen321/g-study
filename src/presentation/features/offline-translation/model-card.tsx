import { DownloadProgressIndicator } from '@/presentation/components/download-progress';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Loading } from '@/presentation/components/loading';
import { Text } from '@/presentation/components/text';
import { offlineTranslationErrorKeys } from '@/presentation/utils/offline-translation-error';

import { useTranslationModels } from './use-models';

/** Reused in Settings and the missing-model editor so downloading does not discard a draft. */
export function TranslationModelCard({
  compact = false,
}: {
  compact?: boolean;
}) {
  const model = useTranslationModels();
  if (compact && model.status?.ready) {
    return (
      <Text
        t18n="offlineTranslation.savedModel"
        variant="caption"
        tone="secondary"
      />
    );
  }
  return (
    <Card testID="offlineTranslation.models">
      <Block gap="md">
        <Text t18n="offlineTranslation.pair" variant="sectionTitle" />
        <Text
          t18n={
            compact
              ? 'offlineTranslation.downloadOnce'
              : 'offlineTranslation.localDescription'
          }
          tone="secondary"
        />
        {!model.status && !model.error && <Loading />}
        {model.status && (
          <Text
            t18n={
              !model.status.supported
                ? 'offlineTranslation.unsupported'
                : model.status.ready
                ? 'offlineTranslation.ready'
                : 'offlineTranslation.modelMissing'
            }
            testID="offlineTranslation.status"
          />
        )}
        {!compact && model.status?.supported && (
          <Text
            t18n={
              model.status.ready
                ? 'offlineTranslation.savedModel'
                : 'offlineTranslation.downloadOnce'
            }
            variant="bodySmall"
            tone="secondary"
          />
        )}
        {model.operation ? (
          <>
            <Loading
              labelKey={
                model.operation === 'downloading'
                  ? model.status?.downloadState === 'preparing'
                    ? 'offlineTranslation.preparingDownload'
                    : model.status?.downloadState === 'installing'
                    ? 'offlineTranslation.installingModel'
                    : model.status?.downloadState === 'waitingForWifi'
                    ? 'offlineTranslation.waitingForWifi'
                    : model.status?.downloadState === 'waitingForNetwork'
                    ? 'offlineTranslation.waitingForNetwork'
                    : 'offlineTranslation.downloading'
                  : 'offlineTranslation.removing'
              }
            />
            {model.operation === 'downloading' && (
              <DownloadProgressIndicator
                progress={model.status?.downloadProgress ?? null}
                startedAt={model.status?.downloadStartedAt}
                indeterminate
                testID="offlineTranslation.downloadProgress"
              />
            )}
            <Text t18n="offlineTranslation.waitForSdk" tone="secondary" />
            {model.operation === 'downloading' && model.stopDownloadWait && (
              <>
                <Button
                  t18n="offlineTranslation.stopWaiting"
                  variant="outline"
                  onPress={model.stopDownloadWait}
                  testID="offlineTranslation.stopWaiting"
                />
                <Text
                  t18n="offlineTranslation.stopWaitingNote"
                  variant="caption"
                  tone="secondary"
                />
              </>
            )}
          </>
        ) : (
          model.status?.supported &&
          (model.status.ready ? (
            !compact && (
              <Button
                t18n="offlineTranslation.remove"
                variant="destructive"
                onPress={model.requestRemove}
                testID="offlineTranslation.remove"
              />
            )
          ) : (
            <>
              <Button
                t18n="offlineTranslation.download"
                onPress={model.requestDownload}
                testID="offlineTranslation.download"
              />
            </>
          ))
        )}
        {model.error && (
          <Text
            t18n={offlineTranslationErrorKeys[model.error.code]}
            tone="error"
            accessibilityRole="alert"
          />
        )}
        {!model.operation && (
          <Button
            t18n="offlineTranslation.refresh"
            variant="outline"
            onPress={model.retry}
            testID="offlineTranslation.refresh"
          />
        )}
      </Block>
    </Card>
  );
}
