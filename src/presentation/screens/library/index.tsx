import { LibraryScopes } from './components/library-scopes';
import { useEffect, useState } from 'react';
import type { StaticScreenProps } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { remoteUpdatesEnabled } from '@/presentation/features/remote-updates/use-updates';
import { CatalogContent } from '@/presentation/screens/catalog';
import { FlatList, View } from 'react-native';

import type { MaterialSummary } from '@/domain/entities/material/material';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Loading } from '@/presentation/components/loading';
import { libraryErrorKey } from '@/presentation/components/material-editor/error-key';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import { Text } from '@/presentation/components/text';

import { LibraryFilters } from './components/library-filters';
import { MaterialCard } from './components/material-card';
import { useLibraryViewModel } from './hook';
import { styles } from './styles';

/** Library tab screen for searching, filtering, creating, and opening reading materials. */
export function LibraryScreen({
  route,
}: StaticScreenProps<{ discover?: boolean } | undefined>) {
  const [discover, setDiscover] = useState(false);
  const navigation = useNavigation();
  useEffect(() => {
    if (route.params?.discover !== undefined)
      setDiscover(route.params.discover);
  }, [route.params]);
  const model = useLibraryViewModel();
  const { result } = model;
  const { showBottomSheet, showPopup } = useOverlays();
  const hasSearch = model.query.trim().length > 0;

  function confirmDelete(item: MaterialSummary) {
    showPopup(
      ({ dismiss }) => (
        <Block gap="md">
          <Text variant="label">{item.title}</Text>
          <Text t18n="library.deleteDescription" />
          <Button
            t18n="common.cancel"
            variant="outline"
            onPress={dismiss}
            testID="library.delete.cancel"
          />
          <Button
            t18n="library.delete"
            variant="destructive"
            testID="library.delete.confirm"
            onPress={() => {
              dismiss();
              model.remove(item);
            }}
          />
        </Block>
      ),
      { titleKey: 'library.deleteTitle' },
    );
  }

  function showMaterialActions(item: MaterialSummary) {
    showBottomSheet(
      ({ dismiss }) => (
        <Block gap="sm">
          <Text variant="cardTitle" numberOfLines={2}>
            {item.title}
          </Text>
          {!item.archived && (
            <>
              <Button
                t18n="library.read"
                variant="secondary"
                icon={<Icon name="bookOpen" size="sm" tone="onSelected" />}
                disabled={model.busy}
                onPress={() => {
                  dismiss();
                  model.openReader(item.id);
                }}
                testID={`library.sheet.read.${item.id}`}
              />
              <Button
                t18n="library.edit"
                variant="outline"
                icon={<Icon name="edit" size="sm" tone="action" />}
                disabled={model.busy}
                onPress={() => {
                  dismiss();
                  model.edit(item.id);
                }}
                testID={`library.edit.${item.id}`}
              />
            </>
          )}
          <Button
            t18n={item.archived ? 'library.restore' : 'library.archive'}
            variant="outline"
            icon={
              <Icon
                name={item.archived ? 'restore' : 'archive'}
                size="sm"
                tone="action"
              />
            }
            disabled={model.busy}
            onPress={() => {
              dismiss();
              model.toggleArchive(item);
            }}
            testID={`library.archive.${item.id}`}
          />
          <Button
            t18n="library.delete"
            variant="destructive"
            icon={<Icon name="trash" size="sm" tone="error" />}
            disabled={model.busy}
            onPress={() => confirmDelete(item)}
            testID={`library.delete.${item.id}`}
          />
        </Block>
      ),
      { titleKey: 'library.moreActions', scroll: true },
    );
  }

  return (
    <>
      <Header
        titleKey="library.title"
        testID="library.header"
        rightAction={
          discover && remoteUpdatesEnabled ? (
            <IconButton
              icon="download"
              labelKey="downloads.manage"
              onPress={() => navigation.navigate('LearningDownloads')}
              testID="library.downloads"
            />
          ) : (
            <IconButton
              icon="add"
              labelKey="library.add"
              onPress={model.create}
              disabled={model.busy}
              testID="library.button.add"
            />
          )
        }
      />
      <ScreenWrapper
        safeAreaEdges={['left', 'right']}
        contentWidth="full"
        padding="none"
        testID="library.screen.root"
      >
        <View style={[screenStyles.column, styles.scopeSection]}>
          <LibraryScopes discover={discover} onChange={setDiscover} />
        </View>
        {discover ? (
          <CatalogContent />
        ) : (
          <FlatList
            style={styles.list}
            contentContainerStyle={[screenStyles.column, styles.listContent]}
            automaticallyAdjustsScrollIndicatorInsets={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            data={model.items ?? []}
            keyExtractor={item => item.id}
            ListHeaderComponent={
              <Block gap="md">
                <LibraryFilters
                  query={model.query}
                  onQueryChange={model.setQuery}
                  archived={model.archived}
                  onArchivedChange={model.setArchived}
                  resultCount={model.items?.length ?? null}
                />
                {model.loading && model.items !== null && (
                  <Loading testID="library.refreshing" />
                )}
                {result === null && model.items === null ? (
                  <Loading variant="skeleton" testID="library.loading" />
                ) : result?.kind === 'left' ? (
                  <ErrorState
                    variant={model.items !== null ? 'banner' : 'card'}
                    descriptionKey={
                      model.retryExhausted
                        ? 'state.retryLimit'
                        : model.items !== null
                        ? 'state.cachedDescription'
                        : 'state.loadDescription'
                    }
                    retrying={model.loading}
                    retryDisabled={!model.canRetry}
                    titleKey={libraryErrorKey(result.error)}
                    onRetry={model.refresh}
                    testID="library.error"
                    retryTestID="library.button.retry"
                  />
                ) : null}
              </Block>
            }
            ListEmptyComponent={
              model.items !== null ? (
                <EmptyState
                  titleKey={
                    hasSearch
                      ? 'library.emptySearch'
                      : model.archived
                      ? 'library.emptyArchived'
                      : 'library.emptyActive'
                  }
                  descriptionKey={
                    hasSearch
                      ? 'library.emptySearchDescription'
                      : model.archived
                      ? 'library.emptyArchivedDescription'
                      : 'library.emptyActiveDescription'
                  }
                  action={
                    hasSearch
                      ? {
                          labelKey: 'library.clearSearch',
                          onPress: () => model.setQuery(''),
                          testID: 'library.button.clearSearchEmpty',
                        }
                      : !model.archived
                      ? {
                          labelKey: 'library.add',
                          onPress: model.create,
                          testID: 'library.empty.add',
                        }
                      : undefined
                  }
                  testID="library.empty"
                />
              ) : undefined
            }
            renderItem={({ item }) => (
              <MaterialCard
                item={item}
                disabled={model.busy}
                onOpenReader={model.openReader}
                onOpenActions={showMaterialActions}
              />
            )}
          />
        )}
      </ScreenWrapper>
    </>
  );
}
