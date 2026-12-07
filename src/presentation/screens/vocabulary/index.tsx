import { FlatList, View } from 'react-native';

import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { IconButton } from '@/presentation/components/icon-button';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import { vocabularyStatusLabels } from '@/presentation/components/vocabulary-editor/labels';
import { VocabularyShortcuts } from './components/vocabulary-shortcuts';
import { vocabularyErrorKey } from '@/presentation/components/vocabulary-editor/labels';

import { VocabularyCard } from './components/vocabulary-card';
import { VocabularyFilters } from './components/vocabulary-filters';
import { VocabularyFilterOptions } from './components/filter-options';
import { VocabularyStudyBar } from './components/vocabulary-study-bar';
import { useVocabularyViewModel } from './hook';
import { styles } from './styles';

/** Vocabulary tab screen for searching, filtering, reviewing, and managing saved words. */
export function VocabularyScreen() {
  const model = useVocabularyViewModel();
  const { showPopup } = useOverlays();
  const { result } = model;
  const filtered =
    model.query.trim().length > 0 ||
    model.status !== undefined ||
    model.materialId !== undefined;
  const selectedMaterial = model.materialId
    ? model.materials.find(item => item.id === model.materialId)
    : undefined;
  const selectedMaterialTitle = model.materialId
    ? selectedMaterial?.title ?? translate('vocabulary.byMaterial')
    : undefined;
  const studyCounts = selectedMaterial ?? model.decks.all;

  function showActions() {
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Button
            t18n="import.title"
            variant="outline"
            testID="vocabulary.import"
            onPress={() => {
              dismiss();
              model.openImport();
            }}
          />
          <Button
            t18n="deck.title"
            variant="outline"
            testID="vocabulary.decks"
            onPress={() => {
              dismiss();
              model.openDecks();
            }}
          />
          <Button
            t18n="dictionary.title"
            variant="outline"
            testID="vocabulary.dictionary.open"
            onPress={() => {
              dismiss();
              model.openDictionary();
            }}
          />
          <Button
            t18n="mistakes.title"
            variant="outline"
            testID="vocabulary.mistakes"
            onPress={() => {
              dismiss();
              model.openMistakes();
            }}
          />
        </Block>
      ),
      { titleKey: 'vocabulary.actions' },
    );
  }

  function showFilters() {
    showPopup(
      ({ dismiss }) => (
        <VocabularyFilterOptions
          initial={{
            archived: model.archived,
            status: model.status,
            materialId: model.materialId,
          }}
          materials={model.materials}
          onApply={value => {
            model.setArchived(value.archived);
            model.setStatus(value.status);
            model.setMaterialId(value.materialId);
            dismiss();
          }}
          onClear={() => {
            model.clearFilters();
            model.setArchived(false);
            dismiss();
          }}
        />
      ),
      { titleKey: 'vocabulary.filters' },
    );
  }

  return (
    <>
      <Header
        titleKey="vocabulary.title"
        testID="vocabulary.header"
        rightAction={
          <View style={styles.headerActions}>
            <IconButton
              icon="add"
              labelKey="vocabulary.add"
              onPress={model.add}
              testID="vocabulary.add"
            />
            <IconButton
              icon="more"
              labelKey="vocabulary.actions"
              onPress={showActions}
              testID="vocabulary.actions"
            />
          </View>
        }
      />
      <ScreenWrapper
        safeAreaEdges={['left', 'right']}
        contentWidth="full"
        padding="none"
        testID="vocabulary.screen.root"
      >
        <FlatList
          style={styles.list}
          contentContainerStyle={[screenStyles.column, styles.listContent]}
          automaticallyAdjustsScrollIndicatorInsets={false}
          data={result?.kind === 'right' ? result.value : []}
          keyExtractor={item => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListHeaderComponent={
            <Block gap="lg">
              <VocabularyFilters
                query={model.query}
                onQueryChange={model.setQuery}
                filtered={
                  model.archived ||
                  model.status !== undefined ||
                  model.materialId !== undefined
                }
                onOpenFilters={showFilters}
                count={result?.kind === 'right' ? result.value.length : null}
                summary={[
                  translate(
                    model.archived
                      ? 'vocabulary.archived'
                      : 'vocabulary.active',
                  ),
                  model.status
                    ? translate(vocabularyStatusLabels[model.status])
                    : null,
                  selectedMaterialTitle,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
              <VocabularyShortcuts
                onDecks={model.openDecks}
                onImport={model.openImport}
              />
              {result === null ? (
                <Loading variant="skeleton" testID="vocabulary.loading" />
              ) : result.kind === 'left' ? (
                <ErrorState
                  titleKey={vocabularyErrorKey(result.error)}
                  descriptionKey="state.loadDescription"
                  onRetry={model.refresh}
                  testID="vocabulary.error"
                />
              ) : null}
              {result?.kind === 'right' &&
                !model.archived &&
                studyCounts.totalCount > 0 &&
                (!model.materialId || selectedMaterial) && (
                  <VocabularyStudyBar
                    scopeTitle={selectedMaterialTitle}
                    dueCount={studyCounts.dueCount}
                    totalCount={studyCounts.totalCount}
                    onPress={model.openReview}
                  />
                )}
            </Block>
          }
          ListEmptyComponent={
            result?.kind === 'right' ? (
              <EmptyState
                titleKey={
                  filtered
                    ? 'vocabulary.emptyFilter'
                    : model.archived
                    ? 'vocabulary.emptyArchived'
                    : 'vocabulary.empty'
                }
                descriptionKey={
                  filtered
                    ? 'library.emptySearchDescription'
                    : model.archived
                    ? 'vocabulary.emptyArchivedDescription'
                    : 'vocabulary.emptyDescription'
                }
                action={
                  filtered
                    ? {
                        labelKey: 'vocabulary.clearFilters',
                        onPress: model.clearFilters,
                        testID: 'vocabulary.clearFilters',
                      }
                    : !model.archived
                    ? {
                        labelKey: 'vocabulary.add',
                        onPress: model.add,
                        testID: 'vocabulary.empty.add',
                      }
                    : undefined
                }
                testID="vocabulary.empty"
              />
            ) : undefined
          }
          renderItem={({ item }) => (
            <VocabularyCard item={item} onPress={model.open} />
          )}
        />
      </ScreenWrapper>
    </>
  );
}
