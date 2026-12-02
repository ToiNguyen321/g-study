import { FlatList, Text as NativeText, View } from 'react-native';

import { vocabularyStatuses } from '@/domain/entities/vocabulary/vocabulary';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Icon } from '@/presentation/components/icon';
import { Input } from '@/presentation/components/input';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import {
  vocabularyErrorKey,
  vocabularyStatusLabels,
} from '@/presentation/components/vocabulary-editor/labels';

import { useVocabularyViewModel } from './hook';
import { styles } from './styles';

export function VocabularyScreen() {
  const model = useVocabularyViewModel();
  const { showPopup } = useOverlays();
  const { result } = model;
  const filtered = model.query.trim().length > 0 || model.status !== undefined;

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

  return (
    <ScreenWrapper
      safeAreaEdges={['left', 'right']}
      testID="vocabulary.screen.root"
    >
      <Block gap="sm">
        <View style={styles.filters}>
          <Button
            t18n="vocabulary.add"
            icon={<Icon name="add" size="sm" tone="onPrimary" />}
            onPress={model.add}
            testID="vocabulary.add"
          />
          <Button
            t18n="review.open"
            variant="outline"
            icon={<Icon name="flashcard" size="sm" tone="action" />}
            onPress={model.openReview}
            testID="vocabulary.review"
          />
          <Button
            t18n="mistakes.title"
            variant="outline"
            icon={<Icon name="mistakes" size="sm" tone="action" />}
            onPress={model.openMistakes}
            testID="vocabulary.mistakes"
          />
        </View>
        <Input
          labelKey="vocabulary.search"
          value={model.query}
          onChangeText={model.setQuery}
          testID="vocabulary.search"
        />
        <View style={styles.filters}>
          <Button
            t18n="vocabulary.active"
            variant={!model.archived ? 'secondary' : 'outline'}
            selected={!model.archived}
            onPress={() => model.setArchived(false)}
            testID="vocabulary.activeFilter"
          />
          <Button
            t18n="vocabulary.archived"
            variant={model.archived ? 'secondary' : 'outline'}
            selected={model.archived}
            onPress={() => model.setArchived(true)}
            testID="vocabulary.archiveFilter"
          />
          <Button
            t18n={
              model.status
                ? vocabularyStatusLabels[model.status]
                : 'vocabulary.allStatuses'
            }
            variant="outline"
            onPress={showStatuses}
            testID="vocabulary.statusFilter"
          />
        </View>
      </Block>
      {result === null ? (
        <Loading testID="vocabulary.loading" />
      ) : result.kind === 'left' ? (
        <ErrorState
          titleKey={vocabularyErrorKey(result.error)}
          onRetry={model.refresh}
          testID="vocabulary.error"
        />
      ) : (
        <FlatList
          style={styles.list}
          contentContainerStyle={styles.listContent}
          data={result.value}
          keyExtractor={item => item.id}
          keyboardShouldPersistTaps="handled"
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
                    }
                  : undefined
              }
              testID="vocabulary.empty"
            />
          }
          renderItem={({ item }) => (
            <Card testID={`vocabulary.entry.${item.id}`}>
              <Block gap="xs">
                <View style={styles.itemRow}>
                  <View style={styles.itemMain}>
                    <Button
                      text={item.surfaceForm}
                      variant="ghost"
                      icon={
                        <Icon name="chevronRight" size="xs" tone="action" />
                      }
                      onPress={() => model.open(item.id)}
                      testID="vocabulary.open"
                    />
                  </View>
                  <View style={styles.statusBadge(item.status)}>
                    <NativeText style={styles.statusText(item.status)}>
                      {translate(vocabularyStatusLabels[item.status])}
                    </NativeText>
                  </View>
                </View>
                {item.senseCount > 1 && (
                  <Text variant="caption" tone="secondary">{`${
                    item.senseCount
                  } ${translate('vocabulary.meaningCount')}`}</Text>
                )}
                {item.firstMeaning ? (
                  <Text tone="secondary">{item.firstMeaning}</Text>
                ) : (
                  <Text tone="secondary" t18n="vocabulary.noMeaning" />
                )}
              </Block>
            </Card>
          )}
        />
      )}
    </ScreenWrapper>
  );
}
