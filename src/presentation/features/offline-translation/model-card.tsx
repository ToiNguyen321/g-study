import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Loading } from '@/presentation/components/loading';
import { Text } from '@/presentation/components/text';
import { offlineTranslationErrorKeys } from '@/presentation/utils/offline-translation-error';

import { useTranslationModels } from './use-models';

/** Reused in Settings and the missing-model editor so downloading does not discard a draft. */
export function TranslationModelCard() {
  const model = useTranslationModels();
  return (
    <Card testID="offlineTranslation.models">
      <Block gap="md">
        <Text t18n="offlineTranslation.pair" variant="sectionTitle" />
        <Text t18n="offlineTranslation.localDescription" tone="secondary" />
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
        <Text
          t18n="offlineTranslation.sizeEstimate"
          variant="bodySmall"
          tone="secondary"
        />
        <Text
          t18n="offlineTranslation.telemetry"
          variant="bodySmall"
          tone="secondary"
        />
        {model.operation ? (
          <>
            <Loading
              labelKey={
                model.operation === 'downloading'
                  ? 'offlineTranslation.downloading'
                  : 'offlineTranslation.removing'
              }
            />
            <Text t18n="offlineTranslation.waitForSdk" tone="secondary" />
          </>
        ) : (
          model.status?.supported &&
          (model.status.ready ? (
            <Button
              t18n="offlineTranslation.remove"
              variant="destructive"
              onPress={model.requestRemove}
              testID="offlineTranslation.remove"
            />
          ) : (
            <>
              <Button
                t18n="offlineTranslation.allowCellular"
                variant={model.allowCellular ? 'secondary' : 'outline'}
                selected={model.allowCellular}
                onPress={model.toggleCellular}
                testID="offlineTranslation.cellular"
              />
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
