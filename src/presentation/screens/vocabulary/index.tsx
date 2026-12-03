import { FlatList, View } from 'react-native';

import { vocabularyStatuses } from '@/domain/entities/vocabulary/vocabulary';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import {
  vocabularyErrorKey,
  vocabularyStatusLabels,
} from '@/presentation/components/vocabulary-editor/labels';

import { VocabularyCard } from './components/vocabulary-card';
import { VocabularyFilters } from './components/vocabulary-filters';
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

  function showStatuses() {
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Button
            t18n="vocabulary.allStatuses"
            selected={model.status === undefined}
            variant={model.status === undefined ? 'secondary' : 'outline'}
            onPress={() => {
              model.setStatus(undefined);
              dismiss();
            }}
          />
          {vocabularyStatuses.map(status => (
            <Button
              key={status}
              t18n={vocabularyStatusLabels[status]}
              selected={model.status === status}
              variant={model.status === status ? 'secondary' : 'outline'}
              onPress={() => {
                model.setStatus(status);
                dismiss();
              }}
              testID={`vocabulary.filter.${status}`}
            />
          ))}
        </Block>
      ),
      { titleKey: 'vocabulary.allStatuses', scroll: true },
    );
  }

  function showMaterials() {
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Button
            t18n="vocabulary.allMaterials"
            selected={!model.materialId}
            variant={!model.materialId ? 'secondary' : 'outline'}
            onPress={() => {
              model.setMaterialId(undefined);
              dismiss();
            }}
          />
          {model.materials.map(material => (
            <Button
              key={material.id}
              text={`${material.title} (${material.totalCount})`}
              selected={model.materialId === material.id}
              variant={
                model.materialId === material.id ? 'secondary' : 'outline'
              }
              onPress={() => {
                model.setMaterialId(material.id);
                dismiss();
              }}
            />
          ))}
        </Block>
      ),
      { titleKey: 'vocabulary.byMaterial', scroll: true },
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
              icon="mistakes"
              labelKey="mistakes.title"
              onPress={model.openMistakes}
              testID="vocabulary.mistakes"
            />
            <Button
              iconOnly
              t18n="vocabulary.add"
              variant="primary"
              icon={<Icon name="add" size="sm" tone="onPrimary" />}
              onPress={model.add}
              testID="vocabulary.add"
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
            archived={model.archived}
            onArchivedChange={model.setArchived}
            selectedMaterialTitle={selectedMaterialTitle}
            status={model.status}
            onOpenMaterials={showMaterials}
            onOpenStatuses={showStatuses}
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
