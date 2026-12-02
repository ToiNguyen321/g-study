import type { StaticScreenProps } from '@react-navigation/native';
import { View } from 'react-native';

import { vocabularyStatuses } from '@/domain/entities/vocabulary/vocabulary';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import {
  vocabularyErrorKey,
  vocabularyStatusLabels,
  vocabularyTypeLabels,
} from '@/presentation/components/vocabulary-editor/labels';

import { useWordDetailViewModel } from './hook';
import { styles } from './styles';

export function WordDetailScreen({
  route,
}: StaticScreenProps<{ vocabularyId: string }>) {
  const vocabularyId = route.params?.vocabularyId ?? '';
  return <WordDetail key={vocabularyId} id={vocabularyId} />;
}

function WordDetail({ id }: { id: string }) {
  const model = useWordDetailViewModel(id);
  const { result, word } = model;

  function showStatuses() {
    model.showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          {vocabularyStatuses.map(status => (
            <Button
              key={status}
              t18n={vocabularyStatusLabels[status]}
              selected={word?.status === status}
              variant={word?.status === status ? 'secondary' : 'outline'}
              onPress={() => {
                dismiss();
                model.setStatus(status);
              }}
              testID={`vocabulary.detail.status.${status}`}
            />
          ))}
        </Block>
      ),
      { titleKey: 'vocabulary.status.change', scroll: true },
    );
  }

  function confirmArchive() {
    model.showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Text
            t18n={
              word?.archived
                ? 'vocabulary.restoreConfirm'
                : 'vocabulary.archiveConfirm'
            }
          />
          <Button
            t18n={word?.archived ? 'vocabulary.restore' : 'vocabulary.archive'}
            variant={word?.archived ? 'primary' : 'destructive'}
            testID="vocabulary.detail.confirmArchive"
            onPress={() => {
              dismiss();
              model.toggleArchive();
            }}
          />
        </Block>
      ),
      {
        titleKey: word?.archived ? 'vocabulary.restore' : 'vocabulary.archive',
      },
    );
  }

  return (
    <>
      <Header
        titleKey="vocabulary.detail"
        onBack={model.goBack}
        testID="vocabulary.detail.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="vocabulary.detail"
      >
        {result === null ? (
          <Loading testID="vocabulary.detail.loading" />
        ) : result.kind === 'left' ? (
          <ErrorState
            titleKey={vocabularyErrorKey(result.error)}
            onRetry={model.reload}
          />
        ) : (
          word && (
            <Block gap="xl">
              <Card>
                <Block gap="md">
                  <Block gap="xs">
                    <Text variant="display">{word.surfaceForm}</Text>
                    <Text
                      t18n={vocabularyTypeLabels[word.type]}
                      tone="secondary"
                    />
                    <Text
                      t18n={vocabularyStatusLabels[word.status]}
                      variant="label"
                    />
                    {word.archived && (
                      <Text t18n="vocabulary.archived" variant="label" />
                    )}
                    {word.lemma && <Text>{word.lemma}</Text>}
                    {word.phonetic && <Text>{word.phonetic}</Text>}
                    {word.partOfSpeech && <Text>{word.partOfSpeech}</Text>}
                    {word.personalNote && <Text>{word.personalNote}</Text>}
                  </Block>
                  {model.error && (
                    <Text
                      t18n={vocabularyErrorKey(model.error)}
                      tone="error"
                      accessibilityRole="alert"
                    />
                  )}
                  <View style={styles.actions}>
                    {!word.archived && (
                      <>
                        <Button
                          t18n="vocabulary.edit"
                          variant="outline"
                          disabled={model.saving}
                          onPress={model.editWord}
                          testID="vocabulary.detail.edit"
                        />
                        <Button
                          t18n="vocabulary.status.change"
                          variant="outline"
                          disabled={model.saving}
                          onPress={showStatuses}
                          testID="vocabulary.detail.status"
                        />
                      </>
                    )}
                    <Button
                      t18n={
                        word.archived
                          ? 'vocabulary.restore'
                          : 'vocabulary.archive'
                      }
                      variant="outline"
                      disabled={model.saving}
                      onPress={confirmArchive}
                      testID="vocabulary.detail.archive"
                    />
                  </View>
                </Block>
              </Card>
              <Block gap="md">
                <Text
                  t18n="vocabulary.meaning"
                  variant="sectionTitle"
                  accessibilityRole="header"
                />
                {word.senses.length === 0 && (
                  <Text t18n="vocabulary.noMeaning" tone="secondary" />
                )}
                {word.senses.map(sense => (
                  <Card key={sense.id}>
                    <Block gap="xs">
                      <Text variant="cardTitle">{sense.meaning}</Text>
                      {sense.definition && <Text>{sense.definition}</Text>}
                      {sense.example && <Text>{sense.example}</Text>}
                      {sense.exampleTranslation && (
                        <Text tone="secondary">{sense.exampleTranslation}</Text>
                      )}
                      {!word.archived && (
                        <Button
                          t18n="vocabulary.editSense"
                          variant="ghost"
                          onPress={() => model.editSense(sense)}
                          disabled={model.saving}
                          testID="vocabulary.detail.editSense"
                        />
                      )}
                    </Block>
                  </Card>
                ))}
                {!word.archived && (
                  <Button
                    t18n="vocabulary.addSense"
                    onPress={() => model.editSense()}
                    disabled={model.saving}
                    testID="vocabulary.detail.addSense"
                  />
                )}
              </Block>
              {word.occurrences.length > 0 && (
                <Block gap="md">
                  <Text
                    t18n="vocabulary.context"
                    variant="sectionTitle"
                    accessibilityRole="header"
                  />
                  {word.occurrences.map(occurrence => (
                    <Card key={occurrence.id}>
                      <Block gap="xs">
                        <Text variant="cardTitle">
                          {occurrence.materialTitle}
                        </Text>
                        <Text tone="secondary">
                          {occurrence.contextSnapshot}
                        </Text>
                        <Text
                          t18n="reader.annotation.selection"
                          variant="label"
                        />
                        <Text>{occurrence.text}</Text>

                        {occurrence.currentSource ? (
                          <Button
                            t18n="vocabulary.openSource"
                            variant="ghost"
                            onPress={() => model.openSource(occurrence)}
                            testID="vocabulary.detail.source"
                          />
                        ) : (
                          <Text
                            t18n="vocabulary.history"
                            tone="secondary"
                            testID="vocabulary.detail.snapshot"
                          />
                        )}
                      </Block>
                    </Card>
                  ))}
                </Block>
              )}
              {word.nextDueAt && (
                <Block gap="xs">
                  <Text
                    t18n="vocabulary.due"
                    variant="sectionTitle"
                    accessibilityRole="header"
                  />
                  <Text>{new Date(word.nextDueAt).toLocaleDateString()}</Text>
                </Block>
              )}
            </Block>
          )
        )}
      </ScreenWrapper>
    </>
  );
}
