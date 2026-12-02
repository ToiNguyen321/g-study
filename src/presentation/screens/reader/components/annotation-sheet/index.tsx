import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { FlatList, Pressable } from 'react-native';

import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';

import { readerErrorKey } from '../../error-key';
import { styles } from '../../styles';
import { useAnnotationSheet } from './hook';
import type { AnnotationSheetProps } from './hook';

export function AnnotationSheet(props: AnnotationSheetProps) {
  const model = useAnnotationSheet(props);
  const { original } = props;

  return (
    <Block gap="md" testID="reader.annotation.sheet">
      <Block gap="xs">
        <Text variant="label" t18n="reader.annotation.selection" />
        <Text testID="reader.annotation.selectedText">
          {model.selection.text}
        </Text>
        <Text variant="label" t18n="reader.annotation.context" />
        <Text tone="secondary">{props.segment.text}</Text>
      </Block>
      {!original && (
        <Block gap="sm">
          {model.words.length > 0 && (
            <>
              <Text
                t18n="reader.annotation.chooseWords"
                variant="bodySmall"
                tone="secondary"
              />
              <FlatList
                horizontal
                data={model.words}
                extraData={[model.selection, model.saving]}
                keyboardShouldPersistTaps="handled"
                keyExtractor={word => String(word.start)}
                renderItem={({ item: word }) => {
                  const selected =
                    word.start >= model.selection.start &&
                    word.end <= model.selection.end;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected, disabled: model.saving }}
                      disabled={model.saving}
                      style={[styles.word, selected && styles.selectedWord]}
                      onPress={() => model.chooseWord(word)}
                      testID={`reader.annotation.word.${word.start}`}
                    >
                      <Text tone={selected ? 'onSelected' : 'primary'}>
                        {word.text}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </>
          )}
          <Button
            t18n="reader.annotation.whole"
            variant="outline"
            onPress={model.resetSelection}
            disabled={model.saving}
          />
        </Block>
      )}
      {!original && (
        <Button
          t18n="vocabulary.manual"
          variant="outline"
          onPress={model.openVocabulary}
          disabled={model.saving || model.confirm !== null}
          testID="reader.annotation.vocabulary"
        />
      )}
      <Input
        labelKey="reader.annotation.note"
        value={model.note}
        onChangeText={model.setNote}
        multiline
        errorKey={
          model.error?.code === 'noteRequired'
            ? readerErrorKey(model.error)
            : undefined
        }
        disabled={model.saving || model.confirm !== null}
        renderInput={inputProps => <BottomSheetTextInput {...inputProps} />}
        testID="reader.annotation.note"
      />
      {model.error && model.error.code !== 'noteRequired' && (
        <Text
          t18n={readerErrorKey(model.error)}
          tone="error"
          accessibilityRole="alert"
        />
      )}
      {model.confirm !== null ? (
        <Card>
          <Block gap="sm">
            <Text
              t18n={
                model.confirm === 'delete'
                  ? 'reader.annotation.confirmDelete'
                  : 'reader.annotation.confirmDiscard'
              }
              accessibilityRole="alert"
            />
            <Button
              t18n={
                model.confirm === 'delete'
                  ? 'reader.annotation.delete'
                  : model.confirm === 'vocabulary'
                  ? 'vocabulary.manual'
                  : 'library.editor.discard'
              }
              variant="destructive"
              loading={model.saving}
              onPress={
                model.confirm === 'delete'
                  ? () => model.mutate('delete')
                  : model.confirm === 'vocabulary'
                  ? model.discardAndOpenVocabulary
                  : props.dismiss
              }
              testID="reader.annotation.confirm"
            />
            <Button
              t18n="common.continueEditing"
              variant="ghost"
              disabled={model.saving}
              onPress={() => model.setConfirm(null)}
            />
          </Block>
        </Card>
      ) : (
        <Block gap="sm">
          <Button
            t18n="reader.annotation.save"
            onPress={() => model.mutate('note')}
            loading={model.saving}
            testID="reader.annotation.save"
          />
          {!original && (
            <Button
              t18n="reader.annotation.highlight"
              variant="outline"
              disabled={model.saving || model.note.trim().length > 0}
              onPress={() => model.mutate('highlight')}
              testID="reader.annotation.highlight"
            />
          )}
          {original && (
            <Button
              t18n="reader.annotation.delete"
              variant="ghost"
              disabled={model.saving}
              onPress={() => model.setConfirm('delete')}
              testID="reader.annotation.delete"
            />
          )}
        </Block>
      )}
    </Block>
  );
}
