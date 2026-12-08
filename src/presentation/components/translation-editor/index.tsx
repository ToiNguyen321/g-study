import { FormLayout } from '@/presentation/components/form-layout';
import { translationTextLimit } from '@/domain/entities/translation/translation';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';

import { useTranslationEditor } from './hook';
import type { TranslationEditorInput } from './hook';
import { offlineTranslationErrorKeys } from '@/presentation/utils/offline-translation-error';
import {
  TranslationAttribution,
  TranslationReferenceHeading,
} from '@/presentation/features/offline-translation/attribution';
import { TranslationModelCard } from '@/presentation/features/offline-translation/model-card';
import { translationErrorKey } from './labels';

export function TranslationEditor({
  dismiss,
  registerClose,
  ...input
}: TranslationEditorInput & {
  dismiss: () => void;
  registerClose: (close: () => void) => void;
}) {
  const model = useTranslationEditor(input, dismiss, registerClose);
  const locked = model.discard || model.saving || model.ai.loading;
  return (
    <FormLayout
      testID="translation.editor.root"
      footer={
        model.discard ? (
          <Card>
            <Block gap="sm">
              <Text t18n="translation.discard" accessibilityRole="alert" />
              <Button
                variant="destructive"
                t18n="library.editor.discard"
                onPress={dismiss}
                testID="translation.editor.discard"
              />
              <Button
                variant="outline"
                t18n="common.continueEditing"
                onPress={() => model.setDiscard(false)}
              />
            </Block>
          </Card>
        ) : (
          <Block gap="sm">
            <Button
              t18n="common.save"
              onPress={model.save}
              loading={model.saving}
              disabled={model.ai.loading}
              testID="translation.editor.save"
            />
            {model.suggestion && (
              <Button
                t18n="translation.applyAndSave"
                variant="outline"
                onPress={model.applyAndSave}
                loading={model.saving}
                disabled={model.ai.loading}
                testID="translation.editor.applyAndSave"
              />
            )}
          </Block>
        )
      }
    >
      <Block gap="md">
        <Block gap="xs">
          <Text t18n="translation.original" variant="label" />
          <Text>{input.source}</Text>
        </Block>
        {model.machineText && <TranslationReferenceHeading />}
        <Input
          labelKey="translation.editor.title"
          testID="translation.editor.input"
          value={model.text}
          onChangeText={model.change}
          multiline
          maxLength={translationTextLimit}
          disabled={locked}
          errorKey={model.error ? translationErrorKey(model.error) : undefined}
        />
        {model.catalogReference && (
          <Card>
            <Block gap="xs">
              <Text
                t18n="offlineTranslation.catalogReference"
                variant="label"
              />
              <Text>{model.catalogReference}</Text>
            </Block>
          </Card>
        )}
        {model.machineText && <TranslationAttribution />}
        {model.ai.available && !model.discard && (
          <>
            <Text
              t18n="offlineTranslation.localDescription"
              variant="bodySmall"
              tone="secondary"
            />
            <Button
              variant="outline"
              t18n="offlineTranslation.translate"
              onPress={model.suggest}
              disabled={model.saving}
              loading={model.ai.loading}
              testID="translation.editor.suggest"
            />
            {model.ai.error && (
              <Text
                t18n={offlineTranslationErrorKeys[model.ai.error.code]}
                tone="error"
                accessibilityRole="alert"
              />
            )}
            {model.ai.error?.code === 'modelMissing' && (
              <TranslationModelCard compact />
            )}
            {model.suggestion && (
              <Card>
                <Block gap="sm">
                  <TranslationReferenceHeading />
                  <Text testID="translation.editor.preview">
                    {model.suggestion.output.translatedText}
                  </Text>
                  <TranslationAttribution />

                  <Button
                    t18n="studyAi.apply"
                    variant="outline"
                    onPress={model.apply}
                    disabled={model.saving}
                    testID="translation.editor.apply"
                  />
                  <Button
                    t18n="common.dismiss"
                    variant="outline"
                    onPress={model.dismissSuggestion}
                  />
                </Block>
              </Card>
            )}
          </>
        )}
      </Block>
    </FormLayout>
  );
}
