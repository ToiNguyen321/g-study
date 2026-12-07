import { ContextMeaning } from '@/presentation/features/offline-language/context-meaning';
import { isGeminiAvailable } from '@/app/feature-flags';
import { FormLayout } from '@/presentation/components/form-layout';
import { useState } from 'react';
import { useDictionaryLookup } from '@/presentation/hooks/use-dictionary-lookup';
import { DictionarySuggestions } from '@/presentation/components/dictionary-suggestions';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { View } from 'react-native';

import { vocabularyTypes } from '@/domain/entities/vocabulary/vocabulary';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Input } from '@/presentation/components/input';
import { studyAiErrorKey } from '@/presentation/utils/study-ai-error';
import { Text } from '@/presentation/components/text';

import { isSuggestedVocabulary, useVocabularyEditor } from './hook';
import type { VocabularyEditorProps } from './hook';
import { vocabularyErrorKey, vocabularyTypeLabels } from './labels';
import { styles } from './styles';
import { SuggestedWordSummary } from './suggested-word-summary';

export function VocabularyEditor(props: VocabularyEditorProps) {
  const model = useVocabularyEditor(props);
  const { mode } = props;
  const compact = isSuggestedVocabulary(mode);
  const [showMore, setShowMore] = useState(false);
  const { languageProfile } = useLocalWorkspace();
  const dictionary = useDictionaryLookup(
    model.term,
    languageProfile.id,
    '',
    mode.kind === 'create' ? mode.context ?? '' : '',
  );
  const locked = model.saving || model.confirmDiscard || model.ai.loading;
  const detailsExpanded = showMore || (!compact && model.appliedSuggestion);
  const archived = model.match?.archived === true;
  const canEnterSense =
    mode.kind === 'sense' ||
    (mode.kind === 'create' &&
      !archived &&
      (compact || !model.match || model.choice?.kind === 'new'));
  const meaningField = (
    <Block gap="xs">
      <Input
        labelKey={
          model.requiresMeaning
            ? 'vocabulary.requiredMeaning'
            : mode.kind === 'create' && !model.match
            ? 'vocabulary.optionalMeaning'
            : 'vocabulary.meaning'
        }
        value={model.sense.meaning}
        onChangeText={value => model.changeSense('meaning', value)}
        errorKey={
          model.error?.code === 'meaningRequired'
            ? vocabularyErrorKey(model.error)
            : undefined
        }
        disabled={locked}
        testID="vocabulary.editor.meaning"
      />
      <Text
        t18n="vocabulary.meaningHelp"
        variant="bodySmall"
        tone="secondary"
        testID="vocabulary.editor.meaningHelp"
      />
    </Block>
  );
  const context =
    mode.kind === 'create' && mode.context !== undefined ? (
      <Card>
        <Block gap="xs">
          <Text t18n="reader.annotation.context" variant="label" />
          <Text tone="secondary" variant="bodySmall">
            {mode.context}
          </Text>
        </Block>
      </Card>
    ) : null;

  return (
    <FormLayout
      testID="vocabulary.editor"
      footer={
        <>
          {model.confirmDiscard ? (
            <Card>
              <Block gap="sm">
                <Text
                  t18n="vocabulary.confirmDiscard"
                  accessibilityRole="alert"
                />
                <Button
                  t18n="library.editor.discard"
                  variant="destructive"
                  onPress={props.dismiss}
                  testID="vocabulary.editor.discard"
                />
                <Button
                  t18n="common.continueEditing"
                  variant="outline"
                  onPress={() => model.setConfirmDiscard(false)}
                />
              </Block>
            </Card>
          ) : compact && model.suggestionAlreadySaved && !archived ? (
            <Button
              t18n="common.dismiss"
              variant="outline"
              onPress={model.requestClose}
              disabled={locked}
              testID="vocabulary.editor.close"
            />
          ) : (
            <Button
              t18n={
                compact
                  ? model.match && !archived
                    ? 'vocabulary.addThisMeaning'
                    : 'learning.saveToVocabulary'
                  : 'common.save'
              }
              onPress={model.save}
              loading={model.saving}
              disabled={model.saveDisabled}
              testID="vocabulary.editor.save"
            />
          )}
        </>
      }
    >
      <Block gap="md">
        {canEnterSense &&
          mode.kind === 'create' &&
          mode.source &&
          mode.context &&
          mode.source.text === model.term && (
            <ContextMeaning
              input={{
                location: mode.source,
                request: {
                  term: model.term,
                  context: mode.context,
                  start: mode.source.start,
                  end: mode.source.end,
                },
              }}
              disabled={locked}
              onSelect={model.applyDictionarySense}
              testID="vocabulary.contextMeaning"
            />
          )}
        {compact && (
          <>
            <SuggestedWordSummary word={model.word} />
            {canEnterSense && meaningField}
            {context}
            {model.checkingSuggestion && (
              <Text
                t18n="common.loading"
                variant="bodySmall"
                tone="secondary"
                accessibilityLiveRegion="polite"
              />
            )}
            {model.match && (
              <Text
                t18n={
                  archived
                    ? 'vocabulary.error.archived'
                    : model.suggestionAlreadySaved
                    ? 'vocabulary.meaningAlreadySaved'
                    : 'vocabulary.wordAlreadySaved'
                }
                variant="bodySmall"
                tone={
                  archived
                    ? 'error'
                    : model.suggestionAlreadySaved
                    ? 'success'
                    : 'secondary'
                }
                accessibilityLiveRegion="polite"
                testID="vocabulary.editor.suggestionStatus"
              />
            )}
            <Button
              t18n={
                showMore
                  ? 'vocabulary.hideMoreFields'
                  : 'vocabulary.editDetails'
              }
              variant="outline"
              onPress={() => setShowMore(value => !value)}
              disabled={locked}
              testID="vocabulary.editor.more"
            />
          </>
        )}
        {mode.kind !== 'sense' && (!compact || detailsExpanded) && (
          <>
            <Input
              labelKey="vocabulary.term"
              value={model.word.surfaceForm}
              onChangeText={value => model.changeWord('surfaceForm', value)}
              errorKey={
                model.error?.code === 'termRequired'
                  ? vocabularyErrorKey(model.error)
                  : undefined
              }
              disabled={locked}
              testID="vocabulary.editor.term"
            />
            <View style={styles.options}>
              {vocabularyTypes.map(type => (
                <Button
                  key={type}
                  t18n={vocabularyTypeLabels[type]}
                  selected={model.word.type === type}
                  variant={model.word.type === type ? 'secondary' : 'outline'}
                  disabled={locked}
                  onPress={() => model.changeWord('type', type)}
                  testID={`vocabulary.editor.type.${type}`}
                />
              ))}
            </View>
            {!compact && context}
            {mode.kind === 'word' && (
              <Input
                labelKey="vocabulary.lemma"
                value={model.word.lemma ?? ''}
                onChangeText={value => model.changeWord('lemma', value)}
                disabled={locked}
                testID="vocabulary.editor.lemma"
              />
            )}
            {(mode.kind === 'word' || !model.match) && (
              <>
                <Input
                  labelKey="vocabulary.phonetic"
                  value={model.word.phonetic ?? ''}
                  onChangeText={value => model.changeWord('phonetic', value)}
                  disabled={locked}
                  testID="vocabulary.editor.phonetic"
                />
                <Input
                  labelKey="vocabulary.partOfSpeech"
                  value={model.word.partOfSpeech ?? ''}
                  onChangeText={value =>
                    model.changeWord('partOfSpeech', value)
                  }
                  disabled={locked}
                  testID="vocabulary.editor.partOfSpeech"
                />
              </>
            )}
            {!model.match && (
              <Block gap="xs">
                <Input
                  labelKey="vocabulary.note"
                  value={model.word.personalNote}
                  onChangeText={value =>
                    model.changeWord('personalNote', value)
                  }
                  disabled={locked}
                  testID="vocabulary.editor.note"
                />
                <Text
                  t18n="vocabulary.personalNoteHelp"
                  variant="bodySmall"
                  tone="secondary"
                  testID="vocabulary.editor.personalNoteHelp"
                />
              </Block>
            )}
          </>
        )}
        {!compact && model.match && (
          <Card>
            <Block gap="sm" testID="vocabulary.duplicate">
              <Text
                t18n={
                  archived
                    ? 'vocabulary.error.archived'
                    : 'vocabulary.duplicate'
                }
                variant="label"
              />
              {model.word.personalNote.trim().length > 0 && (
                <Text t18n="vocabulary.existingNote" tone="secondary" />
              )}
              {!archived && (
                <>
                  {model.match.senses.map(sense => {
                    const selected =
                      model.choice?.kind === 'existing' &&
                      model.choice.id === sense.id;
                    return (
                      <Button
                        key={sense.id}
                        text={sense.meaning}
                        selected={selected}
                        variant={selected ? 'secondary' : 'outline'}
                        disabled={locked}
                        onPress={() =>
                          model.choose({ kind: 'existing', id: sense.id })
                        }
                        testID="vocabulary.duplicate.existingSense"
                      />
                    );
                  })}
                  <Button
                    t18n="vocabulary.useNewMeaning"
                    selected={model.choice?.kind === 'new'}
                    variant={
                      model.choice?.kind === 'new' ? 'secondary' : 'outline'
                    }
                    disabled={locked}
                    onPress={() => model.choose({ kind: 'new' })}
                    testID="vocabulary.duplicate.newSense"
                  />
                  {!model.requiresMeaning && (
                    <Button
                      t18n="vocabulary.useWithoutMeaning"
                      selected={model.choice?.kind === 'none'}
                      variant={
                        model.choice?.kind === 'none' ? 'secondary' : 'outline'
                      }
                      disabled={locked}
                      onPress={() => model.choose({ kind: 'none' })}
                      testID="vocabulary.duplicate.withoutSense"
                    />
                  )}
                </>
              )}
            </Block>
          </Card>
        )}
        {canEnterSense && (!compact || detailsExpanded) && (
          <>
            <DictionarySuggestions
              ready={dictionary.ready}
              busy={dictionary.busy}
              error={dictionary.error}
              senses={dictionary.senses}
              disabled={locked || !model.term.trim()}
              onLookup={() => {
                void dictionary.lookup();
              }}
              onLookupContext={
                dictionary.contextualAvailable
                  ? () => {
                      void dictionary.lookupByContext();
                    }
                  : undefined
              }
              contextual={dictionary.contextual}
              onSelect={sense => {
                model.applyDictionarySense(sense);
                dictionary.clear();
              }}
            />
            {!compact && meaningField}
            {!compact && mode.kind === 'create' && !model.appliedSuggestion && (
              <Button
                t18n={
                  showMore
                    ? 'vocabulary.hideMoreFields'
                    : 'vocabulary.moreFields'
                }
                variant="outline"
                disabled={locked}
                onPress={() => setShowMore(current => !current)}
                testID="vocabulary.editor.more"
              />
            )}
            {(mode.kind === 'sense' || detailsExpanded) && (
              <>
                {mode.kind === 'create' && !model.match && (
                  <Input
                    labelKey="vocabulary.lemma"
                    value={model.word.lemma ?? ''}
                    onChangeText={value => model.changeWord('lemma', value)}
                    disabled={locked}
                    testID="vocabulary.editor.lemma"
                  />
                )}
                <Input
                  labelKey="vocabulary.definition"
                  value={model.sense.definition}
                  onChangeText={value => model.changeSense('definition', value)}
                  disabled={locked}
                  multiline
                />
                <Input
                  labelKey="vocabulary.example"
                  value={model.sense.example}
                  onChangeText={value => model.changeSense('example', value)}
                  disabled={locked}
                />
                <Input
                  labelKey="vocabulary.exampleTranslation"
                  value={model.sense.exampleTranslation}
                  onChangeText={value =>
                    model.changeSense('exampleTranslation', value)
                  }
                  disabled={locked}
                />
              </>
            )}
          </>
        )}
        {isGeminiAvailable() &&
          canEnterSense &&
          !model.confirmDiscard &&
          (!compact || detailsExpanded) && (
            <Block gap="sm">
              <Text
                t18n="studyAi.sendVocabulary"
                tone="secondary"
                variant="bodySmall"
              />
              <Button
                variant="outline"
                t18n="vocabulary.suggest"
                loading={model.ai.loading}
                disabled={model.saving || !model.term.trim()}
                onPress={model.suggest}
                testID="vocabulary.editor.suggest"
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
                    <Text testID="vocabulary.editor.suggestion">
                      {model.suggestion.meaning}
                    </Text>
                    {model.suggestion.example && (
                      <Text>{model.suggestion.example}</Text>
                    )}
                    <Button
                      t18n="studyAi.apply"
                      disabled={locked}
                      onPress={model.applySuggestion}
                      testID="vocabulary.editor.apply"
                    />
                    <Button
                      t18n="common.dismiss"
                      variant="outline"
                      onPress={model.dismissSuggestion}
                    />
                  </Block>
                </Card>
              )}
            </Block>
          )}
        {model.error &&
          !['termRequired', 'meaningRequired'].includes(model.error.code) &&
          (model.error.code !== 'duplicateWord' || !model.match) && (
            <Text
              t18n={vocabularyErrorKey(model.error)}
              tone="error"
              accessibilityRole="alert"
            />
          )}
      </Block>
    </FormLayout>
  );
}
