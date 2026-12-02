import { FlatList, View } from 'react-native';

import { assessmentErrorTypes } from '@/domain/entities/ai/ai';
import type { AssessmentIssue } from '@/domain/entities/ai/ai';
import {
  mistakePracticeTypes,
  mistakeStatuses,
} from '@/domain/entities/mistake/mistake';
import type {
  MistakePracticeType,
  MistakeStatus,
} from '@/domain/entities/mistake/mistake';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { mistakeErrorKey } from '@/presentation/utils/mistake-error';

import { useMistakesViewModel } from './hook';
import { styles } from './styles';

const statusLabels = {
  open: 'mistakes.status.open',
  resolved: 'mistakes.status.resolved',
} satisfies Record<MistakeStatus, TranslationKey>;

const sourceLabels = {
  translation: 'mistakes.source.translation',
  dictation: 'mistakes.source.dictation',
  speaking: 'mistakes.source.speaking',
} satisfies Record<MistakePracticeType, TranslationKey>;

function issueTypeKey(type: AssessmentIssue['type']): TranslationKey {
  return `translation.issue.${type}`;
}

export function MistakesScreen() {
  const model = useMistakesViewModel();
  const { showPopup } = useOverlays();
  const filtered = model.type !== undefined || model.practiceType !== undefined;

  function showTypeFilter() {
    model.trackOverlay(
      showPopup(
        ({ dismiss }) => (
          <Block gap="sm">
            <Button
              t18n="mistakes.filter.allTypes"
              selected={model.type === undefined}
              variant={model.type === undefined ? 'secondary' : 'outline'}
              onPress={() => {
                model.setType(undefined);
                dismiss();
              }}
            />
            {assessmentErrorTypes.map(item => (
              <Button
                key={item}
                t18n={issueTypeKey(item)}
                selected={model.type === item}
                variant={model.type === item ? 'secondary' : 'outline'}
                onPress={() => {
                  model.setType(item);
                  dismiss();
                }}
                testID={`mistakes.filter.type.${item}`}
              />
            ))}
          </Block>
        ),
        { titleKey: 'mistakes.filter.type', scroll: true },
      ),
    );
  }

  function showSourceFilter() {
    model.trackOverlay(
      showPopup(
        ({ dismiss }) => (
          <Block gap="sm">
            <Button
              t18n="mistakes.filter.allSources"
              selected={model.practiceType === undefined}
              variant={
                model.practiceType === undefined ? 'secondary' : 'outline'
              }
              onPress={() => {
                model.setPracticeType(undefined);
                dismiss();
              }}
            />
            {mistakePracticeTypes.map(source => (
              <Button
                key={source}
                t18n={sourceLabels[source]}
                selected={model.practiceType === source}
                variant={
                  model.practiceType === source ? 'secondary' : 'outline'
                }
                onPress={() => {
                  model.setPracticeType(source);
                  dismiss();
                }}
                testID={`mistakes.filter.source.${source}`}
              />
            ))}
          </Block>
        ),
        { titleKey: 'mistakes.filter.source', scroll: true },
      ),
    );
  }

  return (
    <>
      <Header
        titleKey="mistakes.title"
        onBack={model.goBack}
        testID="mistakes.header"
      />
      <ScreenWrapper
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="mistakes.screen.root"
      >
        <Block gap="sm">
          <View style={styles.filters}>
            {mistakeStatuses.map(status => (
              <Button
                key={status}
                t18n={statusLabels[status]}
                variant={model.status === status ? 'secondary' : 'outline'}
                selected={model.status === status}
                onPress={() => model.setStatus(status)}
                testID={`mistakes.status.${status}`}
              />
            ))}
          </View>
          <View style={styles.filters}>
            <Button
              t18n={
                model.type
                  ? issueTypeKey(model.type)
                  : 'mistakes.filter.allTypes'
              }
              variant="outline"
              onPress={showTypeFilter}
              testID="mistakes.filter.type"
            />
            <Button
              t18n={
                model.practiceType
                  ? sourceLabels[model.practiceType]
                  : 'mistakes.filter.allSources'
              }
              variant="outline"
              onPress={showSourceFilter}
              testID="mistakes.filter.source"
            />
          </View>
        </Block>
        {model.result === null ? (
          <Loading testID="mistakes.loading" />
        ) : model.result.kind === 'left' ? (
          <ErrorState
            titleKey={mistakeErrorKey(model.result.error)}
            onRetry={model.refresh}
            testID="mistakes.error"
          />
        ) : (
          <FlatList
            style={styles.list}
            contentContainerStyle={styles.listContent}
            data={model.result.value}
            keyExtractor={item => item.id}
            ListEmptyComponent={
              <EmptyState
                titleKey={
                  filtered
                    ? 'mistakes.empty.filtered'
                    : model.status === 'open'
                    ? 'mistakes.empty.open'
                    : 'mistakes.empty.resolved'
                }
                action={
                  filtered
                    ? {
                        labelKey: 'mistakes.clearFilters',
                        onPress: model.clearFilters,
                      }
                    : undefined
                }
                testID="mistakes.empty"
              />
            }
            renderItem={({ item }) => (
              <Card>
                <Block gap="xs">
                  <Button
                    text={translate(issueTypeKey(item.type))}
                    variant="ghost"
                    onPress={() => model.open(item.id)}
                    testID={`mistakes.item.${item.id}`}
                  />
                  {item.original ? <Text>{item.original}</Text> : null}
                  {item.correction ? (
                    <Text tone="secondary">{`${translate(
                      'mistakes.correction',
                    )}: ${item.correction}`}</Text>
                  ) : null}
                  <Text variant="caption" tone="secondary">
                    {`${translate(sourceLabels[item.practiceType])} · ${
                      item.materialTitle
                    } · ${new Date(item.createdAt).toLocaleDateString(
                      'vi-VN',
                    )}`}
                  </Text>
                </Block>
              </Card>
            )}
          />
        )}
      </ScreenWrapper>
    </>
  );
}
