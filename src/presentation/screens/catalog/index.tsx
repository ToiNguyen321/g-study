import { FlatList, View } from 'react-native';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Loading } from '@/presentation/components/loading';
import { Text } from '@/presentation/components/text';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import { CatalogToolbar } from './components/catalog-toolbar';
import { CatalogDeckCollection } from './components/deck-collection';
import { CatalogLessonCard } from './components/lesson-card';
import { useCatalog } from './hook';
import { styles } from './styles';

/** Reused by Library discovery and the stack entry. One virtualized reading list owns the viewport. */
export function CatalogContent() {
  const m = useCatalog();
  return (
    <FlatList
      style={styles.list}
      automaticallyAdjustsScrollIndicatorInsets={false}
      data={m.filtered}
      keyExtractor={lesson => lesson.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[screenStyles.column, styles.content]}
      testID="learning.catalog"
      ListHeaderComponent={
        <Block gap="lg">
          <CatalogToolbar
            query={m.query}
            onQuery={m.setQuery}
            level={m.level}
            onLevel={m.setLevel}
            topics={m.topics}
            topic={m.topic}
            onTopic={m.setTopic}
            onReset={m.reset}
          />
          {m.error && (
            <ErrorState
              titleKey="learning.error"
              descriptionKey={
                m.catalog ? 'state.cachedDescription' : 'state.loadDescription'
              }
              variant={m.catalog ? 'banner' : 'card'}
              onRetry={m.retry}
              retrying={m.loading}
              retryDisabled={m.loading}
              testID="learning.catalog.error"
            />
          )}
          {!m.catalog && !m.error && <Loading variant="skeleton" />}
          {m.catalog && m.loading && (
            <Loading testID="learning.catalog.refreshing" />
          )}
          {m.catalog && (
            <CatalogDeckCollection
              decks={m.catalog.decks}
              copies={m.deckCopies}
              disabled={m.error || m.loading}
              onOpen={m.deck}
            />
          )}
          {m.catalog && (
            <View style={styles.sectionHeading}>
              <Text
                t18n="learning.lessons"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              <Text variant="caption" tone="secondary">{`${
                m.filtered.length
              } ${translate('library.readingUnit')}`}</Text>
            </View>
          )}
        </Block>
      }
      ListEmptyComponent={
        m.catalog && !m.loading && !m.error ? (
          <EmptyState
            titleKey="learning.emptyFilter"
            descriptionKey="library.emptySearchDescription"
            action={{ labelKey: 'learning.reset', onPress: m.reset }}
            testID="learning.catalog.empty"
          />
        ) : undefined
      }
      renderItem={({ item }) => (
        <CatalogLessonCard
          lesson={item}
          progress={m.progress.find(progress => progress.lessonId === item.id)}
          onOpen={m.open}
        />
      )}
    />
  );
}
