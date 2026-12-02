import { FlatList } from 'react-native';

import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Input } from '@/presentation/components/input';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

import { libraryErrorKey } from '@/presentation/components/material-editor/error-key';
import { useLibraryViewModel } from './hook';
import { styles } from './styles';

export function LibraryScreen() {
  const model = useLibraryViewModel();
  const { result } = model;
  return (
    <ScreenWrapper
      safeAreaEdges={['left', 'right']}
      testID="library.screen.root"
    >
      <Block gap="sm">
        <Button
          t18n="library.add"
          onPress={model.create}
          disabled={model.busy}
          testID="library.button.add"
        />
        <Input
          labelKey="library.search"
          value={model.query}
          onChangeText={model.setQuery}
          testID="library.input.search"
        />
        <Text
          t18n={model.archived ? 'library.archived' : 'library.active'}
          variant="heading"
          accessibilityRole="header"
        />
        <Button
          t18n={model.archived ? 'library.active' : 'library.archived'}
          variant="secondary"
          onPress={() => model.setArchived(!model.archived)}
          testID="library.button.filter"
        />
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
              <Block gap="xs">
                <Text variant="cardTitle">{item.title}</Text>
                {item.tags.length > 0 && (
                  <Text tone="secondary">{item.tags.join(', ')}</Text>
                )}
                {!item.archived && (
                  <Block gap="xs">
                    <Button
                      t18n="library.read"
                      variant="secondary"
                      disabled={model.busy}
                      onPress={() => model.openReader(item.id)}
                      testID={`library.read.${item.id}`}
                    />
                    <Button
                      t18n="library.edit"
                      variant="outline"
                      disabled={model.busy}
                      onPress={() => model.edit(item.id)}
                      testID={`library.edit.${item.id}`}
                    />
                  </Block>
                )}
                <Button
                  t18n={item.archived ? 'library.restore' : 'library.archive'}
                  variant="ghost"
                  disabled={model.busy}
                  onPress={() => model.toggleArchive(item)}
                  testID={`library.archive.${item.id}`}
                />
              </Block>
            </Card>
          )}
        />
      )}
    </ScreenWrapper>
  );
}
