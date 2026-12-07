import { isGeminiAvailable } from '@/app/feature-flags';
import { FormLayout } from '@/presentation/components/form-layout';
import { translationTextLimit } from '@/domain/entities/translation/translation';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';

import { useTranslationEditor } from './hook';
import type { TranslationEditorInput } from './hook';
import { studyAiErrorKey } from '@/presentation/utils/study-ai-error';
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
        {isGeminiAvailable() && !model.discard && (
          <>
            <Text
              t18n="studyAi.sendSentence"
              variant="bodySmall"
              tone="secondary"
            />
            <Button
              variant="outline"
              t18n="translation.suggest"
              onPress={model.suggest}
              disabled={model.saving}
              loading={model.ai.loading}
              testID="translation.editor.suggest"
            />
            {model.ai.error && (
              <Text
                t18n={studyAiErrorKey(model.ai.error)}
                tone="error"
                accessibilityRole="alert"
              />
            )}
            {model.suggestion && (
              <Card>
                <Block gap="sm">
                  <Text t18n="studyAi.suggestion" variant="label" />
                  <Text testID="translation.editor.preview">
                    {model.suggestion.output.translatedText}
                  </Text>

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
