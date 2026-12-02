import { FlatList, View } from 'react-native';

import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Icon } from '@/presentation/components/icon';
import { Input } from '@/presentation/components/input';
import { Loading } from '@/presentation/components/loading';
import type { MaterialSummary } from '@/domain/entities/material/material';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { libraryErrorKey } from '@/presentation/components/material-editor/error-key';

import { useLibraryViewModel } from './hook';
import { styles } from './styles';

export function LibraryScreen() {
  const model = useLibraryViewModel();
  const { result } = model;
  const { showPopup } = useOverlays();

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
  return (
    <ScreenWrapper
      safeAreaEdges={['left', 'right']}
      testID="library.screen.root"
    >
      <Block gap="sm">
        <View style={styles.filterRow}>
          <Text
            t18n={model.archived ? 'library.archived' : 'library.active'}
            variant="sectionTitle"
            accessibilityRole="header"
          />
          <Button
            t18n="library.add"
            icon={<Icon name="add" size="sm" tone="onPrimary" />}
            onPress={model.create}
            disabled={model.busy}
            testID="library.button.add"
          />
        </View>
        <Input
          labelKey="library.search"
          value={model.query}
          onChangeText={model.setQuery}
          testID="library.input.search"
        />
        <View style={styles.filterRow}>
          <Button
            t18n={model.archived ? 'library.active' : 'library.archived'}
            variant="secondary"
            onPress={() => model.setArchived(!model.archived)}
            testID="library.button.filter"
          />
        </View>
      </Block>
      {result === null ? (
        <Loading testID="library.loading" />
      ) : result.kind === 'left' ? (
        <ErrorState
          titleKey={libraryErrorKey(result.error)}
          onRetry={model.refresh}
          testID="library.error"
          retryTestID="library.button.retry"
        />
      ) : (
        <FlatList
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          data={result.value}
          keyExtractor={item => item.id}
          ListEmptyComponent={
            <EmptyState
              titleKey={
                model.query.trim().length > 0
                  ? 'library.emptySearch'
                  : model.archived
                  ? 'library.emptyArchived'
                  : 'library.emptyActive'
              }
              testID="library.empty"
            />
          }
          renderItem={({ item }) => (
            <Card testID={`library.item.${item.id}`}>
              <Block gap="sm">
                <View style={styles.cardTop}>
                  <View style={styles.titleWrap}>
                    <Text variant="cardTitle" numberOfLines={2}>
                      {item.title}
                    </Text>
                    {item.tags.length > 0 && (
                      <View style={styles.tagsPill}>
                        <Text variant="caption" tone="secondary">
                          {item.tags.join(' · ')}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
                <View style={styles.cardActions}>
                  {!item.archived && (
                    <>
                      <View style={styles.primaryAction}>
                        <Button
                          t18n="library.read"
                          variant="secondary"
                          icon={
                            <Icon name="bookOpen" size="sm" tone="onSelected" />
                          }
                          disabled={model.busy}
                          onPress={() => model.openReader(item.id)}
                          testID={`library.read.${item.id}`}
                        />
                      </View>
                      <Button
                        t18n="library.edit"
                        variant="outline"
                        icon={<Icon name="edit" size="sm" tone="action" />}
                        disabled={model.busy}
                        onPress={() => model.edit(item.id)}
                        testID={`library.edit.${item.id}`}
                      />
                    </>
                  )}
                  <Button
                    t18n={item.archived ? 'library.restore' : 'library.archive'}
                    variant="ghost"
                    icon={
                      <Icon
                        name={item.archived ? 'restore' : 'archive'}
                        size="sm"
                        tone="action"
                      />
                    }
                    disabled={model.busy}
                    onPress={() => model.toggleArchive(item)}
                    testID={`library.archive.${item.id}`}
                  />
                  <Button
                    t18n="library.delete"
                    variant="destructive"
                    disabled={model.busy}
                    onPress={() => confirmDelete(item)}
                    testID={`library.delete.${item.id}`}
                  />
                </View>
              </Block>
            </Card>
          )}
        />
      )}
    </ScreenWrapper>
  );
}
