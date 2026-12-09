import { useEffect, useRef } from 'react';
import type { StaticScreenProps } from '@react-navigation/native';
import { FlatList, View } from 'react-native';
import type { CatalogEntry } from '@/domain/remote-updates/catalog';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { Button } from '@/presentation/components/button';
import { IconButton } from '@/presentation/components/icon-button';
import { SearchBar } from '@/presentation/components/search-bar';
import { Block } from '@/presentation/components/block';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { DownloadJobStrip } from '@/presentation/features/learning/download-job-strip';
import { learningTopicLabel } from '@/presentation/features/learning/topic-label';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import { CatalogItemRow } from './components/item-row';
import { CatalogPagination } from './components/pagination';
import { CatalogFilterForm } from './components/filter-form';
import { useCatalogItems } from './hook';
import type { CatalogItemEntry } from './hook';
import { translate } from '@/locales/i18n';
import { styles } from './styles';
/** One focused item list. Its route fixes the folder; all filter controls live in a popup, and Back is native stack navigation. */
export function CatalogItemsScreen({
  route,
}: StaticScreenProps<CatalogItemEntry>) {
  const m = useCatalogItems(route.params),
    overlays = useOverlays(),
    list = useRef<FlatList<CatalogEntry>>(null);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [m.page, m.query, m.status, m.nameSort]);
  const title = `${m.level ? m.level + ' · ' : ''}${translate(
    m.kind === 'lesson' ? 'catalog.lessonTitle' : 'catalog.deckTitle',
  )}`;
  const statusLabels = {
    downloaded: 'updates.downloaded',
    missing: 'updates.new',
    update: 'updates.updated',
  } as const;
  function filters() {
    overlays.showPopup(
      ({ dismiss }) => (
        <CatalogFilterForm
          status={m.status}
          topic={m.topic}
          topics={m.topics}
          nameSort={m.nameSort}
          onApply={(status, nameSort, topic) => {
            m.applyFilters(status, nameSort, topic);
            dismiss();
          }}
        />
      ),
      { titleKey: 'learning.filterOptions', scroll: false, height: '70%' },
    );
  }
  return (
    <>
      <Header title={title} onBack={m.back} testID="catalog.items.header" />
      <ScreenWrapper
        padding="none"
        contentWidth="full"
        safeAreaEdges={['left', 'right', 'bottom']}
      >
        <View style={[screenStyles.column, styles.controls]}>
          <View style={styles.searchRow}>
            <View style={styles.search}>
              <SearchBar
                labelKey="catalog.search"
                value={m.query}
                onChangeText={m.setQuery}
                testID="learning.catalog.search"
                clearTestID="learning.catalog.clearSearch"
                clearLabelKey="library.clearSearch"
              />
            </View>
            <IconButton
              icon="filter"
              labelKey="learning.filterOptions"
              onPress={filters}
              testID="learning.catalog.filters"
            />
          </View>
          {(m.status || m.nameSort || m.topic) && (
            <Text
              variant="caption"
              tone="secondary"
              testID="learning.activeFilter"
            >
              {[
                m.topic ? learningTopicLabel(m.topic) : null,
                m.status ? translate(statusLabels[m.status]) : null,
                m.nameSort ? translate('downloads.nameSort') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          )}
        </View>
        <FlatList
          ref={list}
          style={styles.list}
          data={m.pageItems}
          testID="learning.catalog.items"
          keyExtractor={item => item.key}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[screenStyles.column, styles.content]}
          ListHeaderComponent={
            <View style={styles.summary}>
              <Text
                variant="bodySmall"
                tone="secondary"
                testID="learning.results"
              >{`${m.filtered.length} ${translate(
                m.kind === 'lesson'
                  ? 'downloads.lessonsShort'
                  : 'downloads.decksShort',
              )} · ${
                m.filtered.filter(i => i.status === 'downloaded').length
              } ${translate('updates.downloaded')}`}</Text>
              {m.downloadableCount > 0 && (
                <Button
                  t18n="downloads.chooseContent"
                  onPress={() => m.download()}
                  testID="learning.downloadSelection"
                />
              )}
              <DownloadJobStrip job={m.job} onManage={m.manage} />
            </View>
          }
          ListEmptyComponent={
            <Block gap="sm" testID="learning.catalog.empty">
              <Text
                t18n={
                  m.entries.length
                    ? 'learning.noMatches'
                    : 'updates.emptyContent'
                }
              />
              <Button
                t18n="learning.resetFilters"
                variant="ghost"
                onPress={m.reset}
                testID="learning.reset"
              />
            </Block>
          }
          renderItem={({ item }) => (
            <CatalogItemRow
              item={item}
              online={m.online}
              onOpen={() => m.open(item)}
              onDownload={() => m.download(item)}
            />
          )}
        />
        <CatalogPagination
          page={m.page}
          pages={m.pageCount}
          onChange={m.changePage}
        />
      </ScreenWrapper>
    </>
  );
}
