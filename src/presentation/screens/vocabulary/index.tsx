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
        padding="vertical"
        testID="vocabulary.screen.root"
      >
        <View style={screenStyles.column}>
          <VocabularyFilters
            query={model.query}
            onQueryChange={model.setQuery}
            filtered={
              model.archived ||
              model.status !== undefined ||
              model.materialId !== undefined
            }
            onOpenFilters={showFilters}
          />
          {result === null ? (
            <View style={styles.statusSection}>
              <Loading testID="vocabulary.loading" />
            </View>
          ) : result.kind === 'left' ? (
            <View style={styles.statusSection}>
              <ErrorState
                titleKey={vocabularyErrorKey(result.error)}
                onRetry={model.refresh}
                testID="vocabulary.error"
              />
            </View>
          ) : null}
        </View>
        {result?.kind === 'right' && (
          <FlatList
            style={styles.list}
            contentContainerStyle={[screenStyles.column, styles.listContent]}
            automaticallyAdjustsScrollIndicatorInsets={false}
            data={result.value}
            keyExtractor={item => item.id}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              !model.archived ? (
                <VocabularyStudyBar
                  scopeTitle={selectedMaterialTitle}
                  dueCount={studyCounts.dueCount}
                  totalCount={studyCounts.totalCount}
                  onPress={model.openReview}
                />
              ) : undefined
            }
            ListEmptyComponent={
              <EmptyState
                titleKey={
                  filtered
                    ? 'vocabulary.emptyFilter'
                    : model.archived
                    ? 'vocabulary.emptyArchived'
                    : 'vocabulary.empty'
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
            }
            renderItem={({ item }) => (
              <VocabularyCard item={item} onPress={model.open} />
            )}
          />
        )}
      </ScreenWrapper>
    </>
  );
}
