import { useEffect, useState } from 'react';

import type { LanguagePair } from '@/domain/entities/translation/translation';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { useOfflineTranslation } from '@/presentation/hooks/use-offline-translation';
import { offlineTranslationErrorKeys } from '@/presentation/utils/offline-translation-error';

import {
  TranslationAttribution,
  TranslationReferenceHeading,
} from './attribution';
import { TranslationModelCard } from './model-card';

/** Read-only machine reference for a phrase or submitted attempt. It never mutates
 * notes, vocabulary, translations or Assessment and cannot assign a score.
 */
export function OfflineTranslationPreview({
  input,
  testID = 'offlineTranslation.preview',
}: {
  input: LanguagePair & { text: string };
  testID?: string;
}) {
  const local = useOfflineTranslation();
  const { cancel } = local;
  const inputKey = JSON.stringify([
    input.text,
    input.sourceLanguage,
    input.targetLanguage,
  ]);
  const [response, setResponse] = useState<{
    inputKey: string;
    service: typeof local.service;
    text: string;
  } | null>(null);
  const text =
    response?.inputKey === inputKey && response.service === local.service
      ? response.text
      : null;
  useEffect(() => {
    setResponse(null);
    cancel();
  }, [inputKey, local.service, cancel]);
  if (!local.available) return null;
  return (
    <Block gap="sm" testID={testID}>
      <Button
        t18n="offlineTranslation.translate"
        variant="outline"
        loading={local.loading}
        onPress={() => {
          void local.generate(input, value =>
            setResponse({
              inputKey,
              service: local.service,
              text: value.output.translatedText,
            }),
          );
        }}
        testID={`${testID}.translate`}
      />
      {local.error && (
        <Text
          t18n={offlineTranslationErrorKeys[local.error.code]}
          tone="error"
          accessibilityRole="alert"
        />
      )}
      {local.error?.code === 'modelMissing' && <TranslationModelCard compact />}
      {text !== null && (
        <>
          <TranslationReferenceHeading />
          <Text testID={`${testID}.text`}>{text}</Text>
          <TranslationAttribution />
          <Text
            t18n="offlineTranslation.selfCheck"
            tone="secondary"
            variant="bodySmall"
          />
        </>
      )}
    </Block>
  );
}
