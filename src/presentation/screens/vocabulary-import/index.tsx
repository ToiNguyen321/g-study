import { useState } from 'react';
import { Alert, FlatList, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { styles } from './styles';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import type { StaticScreenProps } from '@react-navigation/native';
import { isValidImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Header } from '@/presentation/components/header';
import { Input } from '@/presentation/components/input';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { IconButton } from '@/presentation/components/icon-button';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ImportSourceOptions } from './components/source-options';
import { ImportItemEditor } from './components/item-editor';
import type { ImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import { Text } from '@/presentation/components/text';
import { ImportRow } from './components/import-row';
import { useVocabularyImportViewModel } from './hook';

const csvImportExample =
  'term,meaning\nhabit,thói quen\nskill,kỹ năng\ntake part,tham gia';

/** Paste and review an import; data is written only after explicit confirmation. */
export function VocabularyImportScreen({
  route,
}: StaticScreenProps<
  { deckId?: string; catalogDeckId?: string } | undefined
>): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const [headerHeight, setHeaderHeight] = useState(0);
  const {
    navigation,
    input,
    setInput,
    delimiter,
    setDelimiter,
    showMapping,
    setShowMapping,
    termColumn,
    setTermColumn,
    meaningColumn,
    setMeaningColumn,
    items,
    setItems,
    selected,
    setSelected,
    error,
    busy,
    saved,
    deckName,
    setDeckName,
    createDeck,
    setCreateDeck,
    existingDeckId,
    setExistingDeckId,
    availableDecks,
    savedDeckId,
    savedDetails,
    filter,
    setFilter,
    dictionaryReady,
    suggestMissing,
    ambiguous,
    previewRows,
    preview,
    requestFile,
    save,
    canSave,
    inspectedItems,
    refreshInspection,
    scopeChanged,
  } = useVocabularyImportViewModel(route);
  const { showPopup } = useOverlays();
  const showOptions = () => {
    if (busy) return;
    if (!items) {
      showPopup(
        ({ dismiss }) => (
          <ImportSourceOptions
            initial={{ delimiter, showMapping, termColumn, meaningColumn }}
            onApply={value => {
              setDelimiter(value.delimiter);
              setShowMapping(value.showMapping);
              setTermColumn(value.termColumn);
              setMeaningColumn(value.meaningColumn);
              dismiss();
            }}
          />
        ),
        { titleKey: 'import.options' },
      );
      return;
    }
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          {(['all', 'missing', 'duplicate'] as const).map(value => (
            <Button
              key={value}
              t18n={
                value === 'all'
                  ? 'import.all'
                  : value === 'missing'
                  ? 'import.missing'
                  : 'import.duplicates'
              }
              selected={filter === value}
              variant={filter === value ? 'secondary' : 'outline'}
              onPress={() => {
                setFilter(value);
                dismiss();
              }}
            />
          ))}
          <Button
            t18n="import.selectAll"
            variant="outline"
            onPress={() => {
              setSelected(items.map(isValidImportItem));
              dismiss();
            }}
          />
          {dictionaryReady && (
            <Button
              t18n="import.suggestMissing"
              variant="outline"
              onPress={() => {
                dismiss();
                void suggestMissing();
              }}
            />
          )}
        </Block>
      ),
      { titleKey: 'import.options' },
    );
  };
  const showDestination = () =>
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Button
            t18n="import.newDeck"
            selected={createDeck && !existingDeckId}
            variant="outline"
            onPress={() => {
              setCreateDeck(true);
              setExistingDeckId(undefined);
              dismiss();
            }}
          />
          <Button
            t18n="import.general"
            selected={!createDeck && !existingDeckId}
            variant="outline"
            onPress={() => {
              setCreateDeck(false);
              setExistingDeckId(undefined);
              dismiss();
            }}
          />
          {availableDecks.map(deck => (
            <Button
              key={deck.id}
              text={deck.name}
              selected={existingDeckId === deck.id}
              variant="outline"
              onPress={() => {
                setCreateDeck(false);
                setExistingDeckId(deck.id);
                dismiss();
              }}
            />
          ))}
        </Block>
      ),
      { titleKey: 'import.destination' },
    );
  const editItem = (item: ImportItem, onSave: (next: ImportItem) => void) =>
    showPopup(
      ({ dismiss }) => (
        <ImportItemEditor
          initial={item}
          onSave={next => {
            onSave(next);
            dismiss();
          }}
        />
      ),
      { titleKey: 'import.editItem' },
    );
  const addItem = () => {
    setFilter('all');
    editItem({ term: '', meaning: '' }, next => {
      setItems(current => [...(current ?? []), next]);
      setSelected(current => [...current, true]);
    });
  };
  const removeItem = (index: number) =>
    Alert.alert(
      translate('import.removeTitle'),
      translate('import.removeMessage'),
      [
        { text: translate('common.cancel'), style: 'cancel' },
        {
          text: translate('import.removeItem'),
          style: 'destructive',
          onPress: () => {
            setItems(current => current?.filter((_, i) => i !== index) ?? null);
            setSelected(current => current.filter((_, i) => i !== index));
          },
        },
      ],
    );
  const inputExampleKey =
    delimiter === 'line'
      ? 'import.inputExample.lines'
      : delimiter === 'pipe'
      ? 'import.inputExample.pipe'
      : delimiter === 'tab'
      ? 'import.inputExample.tsv'
      : 'import.inputExample.csv';
  return (
    <>
      <Header
        titleKey="import.title"
        onContentLayout={({ nativeEvent }) =>
          setHeaderHeight(nativeEvent.layout.height)
        }
        onBack={navigation.goBack}
        rightAction={
          saved === null ? (
            <IconButton
              icon="more"
              labelKey="import.options"
              onPress={showOptions}
              disabled={busy}
              testID="import.options"
            />
          ) : undefined
        }
      />
      {items !== null && saved === null ? (
        <ScreenWrapper
          keyboardAware
          keyboardAvoidingBehavior={
            Platform.OS === 'android' ? 'height' : 'padding'
          }
          keyboardVerticalOffset={headerHeight + insets.top}
          safeAreaEdges={['left', 'right', 'bottom']}
          testID="import.preview.screen"
          padding="none"
          contentWidth="full"
          footer={
            <View style={[screenStyles.column, styles.footer]}>
              <Block gap="sm">
                {error && <Text t18n="import.saveError" tone="error" />}
                {error && inspectedItems !== items && (
                  <Button
                    t18n="import.refreshPreview"
                    variant="outline"
                    onPress={refreshInspection}
                    disabled={busy}
                  />
                )}
                <Button
                  t18n="import.save"
                  onPress={save}
                  loading={busy}
                  disabled={!canSave}
                  testID="import.save"
                />
              </Block>
            </View>
          }
        >
          <FlatList
            style={styles.scroll}
            contentContainerStyle={[screenStyles.column, styles.previewContent]}
            automaticallyAdjustsScrollIndicatorInsets={false}
            data={previewRows}
            keyExtractor={row => String(row.index)}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            ListEmptyComponent={
              <Text t18n="import.noFiltered" tone="secondary" />
            }
            ListHeaderComponent={
              <Block gap="sm">
                {route.params?.catalogDeckId && (
                  <Text
                    t18n="learning.personalDeckImportHint"
                    tone="secondary"
                  />
                )}
                <Text variant="caption">{`${selected.filter(Boolean).length}/${
                  items.length
                } ${translate('import.selectedItems')}`}</Text>
                {inspectedItems !== items && (
                  <Text t18n="import.inspecting" variant="caption" />
                )}
                {scopeChanged && (
                  <Text t18n="import.scopeChanged" tone="error" />
                )}
                <Button
                  t18n="import.addItem"
                  variant="outline"
                  onPress={addItem}
                  disabled={busy}
                  testID="import.addItem"
                />
              </Block>
            }
            renderItem={({ item: row }) => {
              return (
                <ImportRow
                  {...row}
                  selected={selected[row.index]}
                  disabled={busy}
                  suggestions={
                    ambiguous.get(row.index)?.term === row.item.term
                      ? ambiguous.get(row.index)?.senses
                      : undefined
                  }
                  onToggle={() =>
                    setSelected(current =>
                      current.map((value, i) =>
                        i === row.index ? !value : value,
                      ),
                    )
                  }
                  onEdit={() =>
                    editItem(row.item, next =>
                      setItems(
                        current =>
                          current?.map((value, i) =>
                            i === row.index ? next : value,
                          ) ?? null,
                      ),
                    )
                  }
                  onRemove={() => removeItem(row.index)}
                  onUseSuggestion={sense =>
                    setItems(
                      current =>
                        current?.map((value, i) =>
                          i === row.index
                            ? {
                                ...value,
                                meaning: sense.meaning,
                                phonetic: value.phonetic || sense.phonetic,
                                partOfSpeech:
                                  value.partOfSpeech || sense.partOfSpeech,
                                example: value.example || sense.example,
                                sourceAttribution: sense.source,
                              }
                            : value,
                        ) ?? null,
                    )
                  }
                />
              );
            }}
          />
        </ScreenWrapper>
      ) : (
        <ScreenWrapper
          keyboardAware
          keyboardAvoidingBehavior={
            Platform.OS === 'android' ? 'height' : 'padding'
          }
          keyboardVerticalOffset={headerHeight + insets.top}
          safeAreaEdges={['left', 'right', 'bottom']}
          testID="import.screen"
          padding="none"
          contentWidth="full"
          footer={
            saved === null && items === null ? (
              <View style={[screenStyles.column, styles.footer]}>
                <Button
                  disabled={busy}
                  testID="import.preview"
                  t18n="import.preview"
                  onPress={preview}
                />
              </View>
            ) : undefined
          }
        >
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[screenStyles.column, styles.content]}
            contentInsetAdjustmentBehavior="never"
            automaticallyAdjustsScrollIndicatorInsets={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
          >
            <Block gap="lg">
              {saved !== null ? (
                <>
                  <Text t18n="import.saved" variant="sectionTitle" />
                  <Text>{String(saved)}</Text>
                  {savedDetails && (
                    <Text>{`${translate('import.resultWords')}: ${
                      savedDetails.words
                    } · ${translate('import.resultSenses')}: ${
                      savedDetails.senses
                    } · ${translate('import.resultCards')}: ${
                      savedDetails.cards
                    } · ${translate('import.resultMemberships')}: ${
                      savedDetails.memberships
                    } · ${translate('import.resultSkipped')}: ${
                      savedDetails.skipped
                    } · ${translate('import.missing')}: ${
                      savedDetails.missing
                    }`}</Text>
                  )}
                  {savedDeckId && (
                    <Button
                      t18n="deck.view"
                      onPress={() =>
                        navigation.navigate('VocabularyDeckDetail', {
                          deckId: savedDeckId,
                          title:
                            availableDecks.find(deck => deck.id === savedDeckId)
                              ?.name ?? deckName,
                        })
                      }
                    />
                  )}
                  <Button
                    t18n="import.toVocabulary"
                    onPress={navigation.goBack}
                  />
                  <Button
                    t18n="import.review"
                    variant="outline"
                    onPress={() =>
                      navigation.navigate(
                        'Review',
                        savedDeckId ? { deckId: savedDeckId } : undefined,
                      )
                    }
                  />
                </>
              ) : items === null ? (
                <>
                  <Text t18n="import.instructions" />
                  {!route.params?.deckId && (
                    <Button
                      text={`${translate('import.destination')}: ${
                        existingDeckId
                          ? availableDecks.find(
                              deck => deck.id === existingDeckId,
                            )?.name ?? translate('deck.title')
                          : translate(
                              createDeck ? 'import.newDeck' : 'import.general',
                            )
                      }`}
                      variant="outline"
                      disabled={busy}
                      onPress={showDestination}
                      testID="import.destination"
                    />
                  )}
                  {createDeck && !route.params?.deckId && !existingDeckId && (
                    <Input
                      disabled={busy}
                      labelKey="import.deckName"
                      value={deckName}
                      onChangeText={setDeckName}
                      maxLength={120}
                    />
                  )}
                  <Input
                    disabled={busy}
                    testID="import.input"
                    labelKey="import.input"
                    value={input}
                    onChangeText={setInput}
                    multiline
                  />
                  <Text
                    t18n={inputExampleKey}
                    variant="bodySmall"
                    tone="secondary"
                    testID="import.input.example"
                  />
                  {!input.trim() && (
                    <Button
                      t18n="import.useCsvExample"
                      variant="outline"
                      disabled={busy}
                      testID="import.useCsvExample"
                      onPress={() => setInput(csvImportExample)}
                    />
                  )}
                  <Button
                    t18n="import.pickFile"
                    variant="outline"
                    disabled={busy}
                    onPress={requestFile}
                  />
                  {error && <Text t18n="import.invalid" tone="error" />}
                </>
              ) : null}
            </Block>
          </ScrollView>
        </ScreenWrapper>
      )}
    </>
  );
}
