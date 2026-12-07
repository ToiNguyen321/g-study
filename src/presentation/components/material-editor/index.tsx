import { FormLayout } from '@/presentation/components/form-layout';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';

import { libraryErrorKey } from './error-key';
import { useMaterialEditor } from './hook';
import type { MaterialEditorProps } from './hook';

export function MaterialEditor(props: MaterialEditorProps) {
  const model = useMaterialEditor(props);
  const { preview } = model;
  if (preview !== null) {
    return (
      <FormLayout
        testID="library.preview.root"
        footer={
          <Block gap="sm">
            {props.onRead && (
              <Button
                t18n="library.read"
                onPress={() => {
                  props.dismiss();
                  props.onRead?.(preview.id);
                }}
                testID="library.preview.read"
              />
            )}
            {props.onStudy && (
              <Button
                t18n="review.study.reader"
                variant="outline"
                onPress={() => {
                  props.dismiss();
                  props.onStudy?.(preview.id);
                }}
                testID="library.preview.study"
              />
            )}
            <Button
              t18n="library.editor.done"
              variant="outline"
              onPress={props.dismiss}
              testID="library.preview.done"
            />
          </Block>
        }
      >
        <Block gap="md">
          <Text
            t18n="library.editor.preview"
            variant="heading"
            accessibilityRole="header"
          />
          <Card>
            <Block gap="sm">
              <Text variant="cardTitle">{preview.title}</Text>
              <Text testID="library.preview.source">{preview.sourceText}</Text>
            </Block>
          </Card>
        </Block>
      </FormLayout>
    );
  }
  const validation =
    model.error?.code === 'validation' ? model.error.reason : undefined;
  const inputsDisabled = model.saving || model.confirmation !== null;
  return (
    <FormLayout
      testID="library.editor.root"
      footer={
        <Block gap="sm">
          {model.confirmation === null ? (
            <Button
              t18n="common.save"
              onPress={() => model.save()}
              loading={model.saving}
              testID="library.editor.save"
            />
          ) : (
            <Card>
              <Block gap="sm">
                <Text
                  t18n={
                    model.confirmation === 'source'
                      ? 'library.editor.confirmSource'
                      : 'library.editor.confirmDiscard'
                  }
                  accessibilityRole="alert"
                />
                {model.confirmation === 'source' ? (
                  <Button
                    t18n="library.editor.saveNewVersion"
                    loading={model.saving}
                    onPress={() => model.save(true)}
                    testID="library.editor.saveVersion"
                  />
                ) : (
                  <Button
                    t18n="library.editor.discard"
                    variant="destructive"
                    onPress={props.dismiss}
                    testID="library.editor.discard"
                  />
                )}
                <Button
                  t18n="common.continueEditing"
                  variant="outline"
                  disabled={model.saving}
                  onPress={() => model.setConfirmation(null)}
                  testID="library.editor.continue"
                />
              </Block>
            </Card>
          )}
        </Block>
      }
    >
      <Block gap="md">
        <Input
          labelKey="library.editor.title"
          value={model.title}
          disabled={inputsDisabled}
          errorKey={
            validation?.startsWith('title') && model.error
              ? libraryErrorKey(model.error)
              : undefined
          }
          onChangeText={value => {
            model.setTitle(value);
            model.setError(null);
          }}
          testID="library.editor.input.title"
        />
        <Input
          labelKey="library.editor.source"
          value={model.sourceText}
          disabled={inputsDisabled}
          multiline
          errorKey={
            validation?.startsWith('source') && model.error
              ? libraryErrorKey(model.error)
              : undefined
          }
          onChangeText={value => {
            model.setSourceText(value);
            model.setError(null);
          }}
          testID="library.editor.input.source"
        />
        <Input
          labelKey="library.editor.tags"
          value={model.tags}
          disabled={inputsDisabled}
          onChangeText={model.setTags}
          testID="library.editor.input.tags"
        />
        {model.error && model.error.code !== 'validation' && (
          <Text
            t18n={libraryErrorKey(model.error)}
            accessibilityRole="alert"
            tone="error"
          />
        )}
      </Block>
    </FormLayout>
  );
}
