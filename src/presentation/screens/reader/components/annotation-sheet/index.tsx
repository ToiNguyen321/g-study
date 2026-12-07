import { ContextMeaning } from '@/presentation/features/offline-language/context-meaning';
import { isGeminiAvailable } from '@/app/feature-flags';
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
import { OfflineTranslationPreview } from '@/presentation/features/offline-translation/preview';

import { styles } from '../../styles';
import { AnnotationActions } from './actions';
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
  const { original, location, segment } = props;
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
        <AnnotationActions
          confirmation={
            model.confirm && {
              kind: model.confirm,
              onCancel: () => model.setConfirm(null),
              onConfirm:
                model.confirm === 'delete'
                  ? () => model.mutate('delete')
                  : model.confirm === 'vocabulary'
                  ? model.discardAndOpenVocabulary
                  : props.dismiss,
            }
          }
          disabled={busy || selectionMissing}
          saving={model.saving}
          canSaveNote={model.note.trim().length > 0}
          onSaveNote={() => model.mutate('note')}
          highlight={
            model.selection &&
            !model.note.trim() &&
            model.annotation?.kind !== 'note'
              ? {
                  alsoSaveVocabulary: model.autoSaveHighlightedVocabulary,
                  onPress: () => model.mutate('highlight'),
                }
              : undefined
          }
          error={model.error}
        />
      }
    >
      <Block gap="md">
        {model.selection && (
          <OfflineTranslationPreview
            key={`${model.selection.start}:${model.selection.end}`}
            input={{
              text: model.selection.text,
              sourceLanguage: model.translationPair.sourceLanguage,
              targetLanguage: model.translationPair.targetLanguage,
            }}
            testID="reader.selection.translation"
          />
        )}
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
              onLookupContext={
                model.dictionary.contextualAvailable
                  ? () => {
                      void model.dictionary.lookupByContext();
                    }
                  : undefined
              }
              contextual={model.dictionary.contextual}
              onSelect={model.applyDictionarySense}
              testIDPrefix="reader.annotation.dictionary"
            />
          </Block>
        )}
        {model.canLookupDictionary && model.selection && (
          <ContextMeaning
            input={{
              location,
              request: {
                term: model.selection.text,
                context: segment.text,
                start: model.selection.start,
                end: model.selection.end,
              },
            }}
            disabled={busy}
            onSelect={model.applyDictionarySense}
            testID="reader.annotation.contextMeaning"
          />
        )}
        {model.canSaveWordNote && (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={translate('reader.annotation.saveWordNote')}
            accessibilityState={{ checked: model.saveWordNote, disabled: busy }}
            disabled={busy}
            onPress={model.toggleSaveWordNote}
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
              {isGeminiAvailable() && (
                <Button
                  t18n="reader.annotation.explainKeyword"
                  variant="secondary"
                  icon={<Icon name="sparkles" size="sm" tone="onSelected" />}
                  loading={model.ai.loading}
                  disabled={busy || selectionMissing}
                  onPress={model.explainKeyword}
                  testID="reader.annotation.explainKeyword"
                />
              )}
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
        {model.annotation && (
          <Button
            t18n="reader.annotation.delete"
            variant="destructive"
            disabled={busy}
            onPress={() => model.setConfirm('delete')}
            testID="reader.annotation.delete"
          />
        )}
      </Block>
    </FormLayout>
  );
}
