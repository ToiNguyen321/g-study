import { FormLayout } from '@/presentation/components/form-layout';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { FlatList, Pressable, View } from 'react-native';

import { highlightColors } from '@/domain/entities/reader/reader';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';
import { DictionarySuggestions } from '@/presentation/components/dictionary-suggestions';
import { vocabularyErrorKey } from '@/presentation/components/vocabulary-editor/labels';
import { studyAiErrorKey } from '@/presentation/utils/study-ai-error';

import { readerErrorKey } from '../../error-key';
import { styles } from '../../styles';
import { useAnnotationSheet } from './hook';
import type { AnnotationSheetProps } from './hook';

const colorLabelKeys = {
  yellow: 'reader.annotation.color.yellow',
  green: 'reader.annotation.color.green',
  blue: 'reader.annotation.color.blue',
  pink: 'reader.annotation.color.pink',
  purple: 'reader.annotation.color.purple',
} as const satisfies Record<(typeof highlightColors)[number], TranslationKey>;

export function AnnotationSheet(props: AnnotationSheetProps) {
  const model = useAnnotationSheet(props);
  const { original } = props;
  const busy = model.saving || model.savingKeyword || model.confirm !== null;
  const selectionMissing = model.selection === null;
  const selectionHint = model.hasSelectionGap
    ? 'reader.annotation.chooseAdjacentWords'
    : model.words.length === 0
    ? 'reader.annotation.chooseWhole'
    : 'reader.annotation.chooseWord';

  return (
    <FormLayout
      sheet
      testID="reader.annotation.sheet"
      footer={
        model.confirm !== null ? (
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
            {(!model.annotation || model.annotation.kind === 'highlight') && (
              <Button
                t18n={
                  model.autoSaveHighlightedVocabulary
                    ? 'reader.annotation.highlightAndSave'
                    : 'reader.annotation.highlight'
                }
                variant={original ? 'outline' : 'secondary'}
                icon={<Icon name="highlighter" size="sm" tone="onSelected" />}
                disabled={
                  busy ||
                  selectionMissing ||
                  (!original && model.note.trim().length > 0)
                }
                onPress={() => model.mutate('highlight')}
                testID="reader.annotation.highlight"
              />
            )}
            <Button
              t18n="reader.annotation.save"
              icon={<Icon name="note" size="sm" tone="onPrimary" />}
              onPress={() => model.mutate('note')}
              disabled={busy || selectionMissing}
              loading={model.saving}
              testID="reader.annotation.save"
            />
            {model.annotation && (
              <Button
                t18n="reader.annotation.delete"
                variant="ghost"
                icon={<Icon name="trash" size="sm" tone="action" />}
                disabled={model.saving}
                onPress={() => model.setConfirm('delete')}
                testID="reader.annotation.delete"
              />
            )}
          </Block>
        )
      }
    >
      <Block gap="md">
        <Block gap="xs">
          <Text variant="label" t18n="reader.annotation.selection" />
          {model.selection ? (
            <Text
              variant="cardTitle"
              accessibilityLiveRegion="polite"
              testID="reader.annotation.selectedText"
            >
              {model.selection.text}
            </Text>
          ) : (
            <Text
              t18n={selectionHint}
              tone="secondary"
              accessibilityLiveRegion="polite"
            />
          )}
          <Text variant="label" t18n="reader.annotation.context" />
          <Text tone="secondary" variant="bodySmall">
            {props.segment.text}
          </Text>
        </Block>
        {!original && (
          <Block gap="sm">
            <View style={styles.modeOptions}>
              <Button
                t18n="reader.annotation.whole"
                variant={model.wholeSentence ? 'secondary' : 'outline'}
                selected={model.wholeSentence}
                disabled={busy}
                onPress={model.toggleWholeSentence}
                testID="reader.annotation.mode.whole"
              />
            </View>
            {model.words.length > 0 && !model.wholeSentence && (
              <FlatList
                horizontal
                contentContainerStyle={styles.wordListContent}
                automaticallyAdjustsScrollIndicatorInsets={false}
                data={model.words}
                extraData={[model.selectedWords, busy]}
                keyboardShouldPersistTaps="handled"
                keyExtractor={word => String(word.start)}
                renderItem={({ item: word }) => {
                  const selected =
                    model.selectedWords?.has(word.start) ?? false;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected, disabled: busy }}
                      disabled={busy}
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
            )}
          </Block>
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
          disabled={busy || selectionMissing}
          renderInput={inputProps => <BottomSheetTextInput {...inputProps} />}
          testID="reader.annotation.note"
        />
        {model.canLookupDictionary && (
          <Block gap="sm">
            <Text
              t18n="reader.annotation.dictionaryHint"
              variant="caption"
              tone="secondary"
            />
            <DictionarySuggestions
              ready={model.dictionary.ready}
              busy={model.dictionary.busy}
              error={model.dictionary.error}
              senses={model.dictionary.senses}
              disabled={busy}
              onLookup={() => {
                void model.dictionary.lookup();
              }}
              onSelect={model.applyDictionarySense}
              testIDPrefix="reader.annotation.dictionary"
            />
          </Block>
        )}
        {model.canSaveWordNote && (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={translate('reader.annotation.saveWordNote')}
            accessibilityState={{ checked: model.saveWordNote, disabled: busy }}
            disabled={busy}
            onPress={() => model.setSaveWordNote(checked => !checked)}
            style={styles.noteOption}
            testID="reader.annotation.saveWordNote"
          >
            <View style={styles.noteCheckbox(model.saveWordNote)}>
              {model.saveWordNote && (
                <Icon name="check" size="xs" tone="action" />
              )}
            </View>
            <View style={styles.noteOptionLabel}>
              <Text t18n="reader.annotation.saveWordNote" />
            </View>
          </Pressable>
        )}
        {!original && (
          <Block gap="sm">
            <View style={styles.sentenceActions}>
              <Button
                t18n="reader.annotation.explainKeyword"
                variant="secondary"
                icon={<Icon name="sparkles" size="sm" tone="onSelected" />}
                loading={model.ai.loading}
                disabled={busy || selectionMissing}
                onPress={model.explainKeyword}
                testID="reader.annotation.explainKeyword"
              />
              <Button
                t18n="vocabulary.manual"
                variant="outline"
                icon={<Icon name="vocabulary" size="sm" tone="action" />}
                onPress={model.openVocabulary}
                disabled={busy || selectionMissing}
                testID="reader.annotation.vocabulary"
              />
            </View>
            {model.ai.error && (
              <Text
                t18n={studyAiErrorKey(model.ai.error)}
                tone="error"
                accessibilityRole="alert"
              />
            )}
            {model.keywordMeaning && (
              <Card testID="reader.annotation.keywordPreview">
                <Block gap="xs">
                  <Text
                    t18n="studyAi.suggestion"
                    variant="caption"
                    tone="secondary"
                  />
                  <Text variant="cardTitle">
                    {[
                      model.keywordMeaning.normalizedForm,
                      model.keywordMeaning.phonetic,
                      model.keywordMeaning.partOfSpeech,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  <Text
                    variant="sectionTitle"
                    testID="reader.annotation.keywordMeaning"
                  >
                    {model.keywordMeaning.meaning}
                  </Text>
                  {model.keywordMeaning.example ? (
                    <Block gap="xs">
                      <Text variant="bodySmall">
                        {model.keywordMeaning.example}
                      </Text>
                      {model.keywordMeaning.exampleTranslation ? (
                        <Text variant="bodySmall" tone="secondary">
                          {model.keywordMeaning.exampleTranslation}
                        </Text>
                      ) : null}
                    </Block>
                  ) : null}
                  {model.keywordError && (
                    <Text
                      t18n={vocabularyErrorKey(model.keywordError)}
                      tone="error"
                      accessibilityRole="alert"
                    />
                  )}
                  <Button
                    t18n={
                      model.keywordSaved
                        ? 'reader.annotation.keywordSaved'
                        : 'reader.annotation.quickSaveKeyword'
                    }
                    variant={model.keywordSaved ? 'secondary' : 'primary'}
                    icon={
                      <Icon
                        name={model.keywordSaved ? 'check' : 'add'}
                        size="sm"
                        tone={model.keywordSaved ? 'onSelected' : 'onPrimary'}
                      />
                    }
                    loading={model.savingKeyword}
                    disabled={model.keywordSaved || model.saving}
                    onPress={model.quickSaveKeyword}
                    testID="reader.annotation.quickSaveKeyword"
                  />
                </Block>
              </Card>
            )}
          </Block>
        )}
        <Block gap="xs">
          <Text t18n="reader.annotation.color" variant="label" />
          <View style={styles.colorRow}>
            {highlightColors.map(swatch => {
              const selected = model.color === swatch;
              return (
                <Pressable
                  key={swatch}
                  accessibilityRole="radio"
                  accessibilityLabel={translate(colorLabelKeys[swatch])}
                  accessibilityState={{
                    checked: selected,
                    disabled: busy || selectionMissing,
                  }}
                  disabled={busy || selectionMissing}
                  onPress={() => model.setColor(swatch)}
                  style={styles.swatch(swatch, selected)}
                  testID={`reader.annotation.color.${swatch}`}
                >
                  {selected && <Icon name="check" size="xs" tone="primary" />}
                </Pressable>
              );
            })}
          </View>
        </Block>
        {model.error && model.error.code !== 'noteRequired' && (
          <Text
            t18n={readerErrorKey(model.error)}
            tone="error"
            accessibilityRole="alert"
          />
        )}
      </Block>
    </FormLayout>
  );
}
