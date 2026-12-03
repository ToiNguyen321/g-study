import { FlatList, View } from 'react-native';

import { assessmentErrorTypes } from '@/domain/entities/ai/ai';
import type { AssessmentIssue } from '@/domain/entities/ai/ai';
import { mistakePracticeTypes } from '@/domain/entities/mistake/mistake';
import type { MistakePracticeType } from '@/domain/entities/mistake/mistake';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import { mistakeErrorKey } from '@/presentation/utils/mistake-error';

import { MistakeCard } from './components/mistake-card';
import { MistakeFilters } from './components/mistake-filters';
import { useMistakesViewModel } from './hook';
import { styles } from './styles';

const sourceLabels = {
  translation: 'mistakes.source.translation',
  dictation: 'mistakes.source.dictation',
  speaking: 'mistakes.source.speaking',
} satisfies Record<MistakePracticeType, TranslationKey>;

function issueTypeKey(type: AssessmentIssue['type']): TranslationKey {
  return `translation.issue.${type}`;
}

function sourceLabelKey(source: MistakePracticeType): TranslationKey {
  return sourceLabels[source];
}

/** Mistake book screen for filtering and reviewing saved practice errors. */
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
        contentWidth="full"
        padding="vertical"
        testID="mistakes.screen.root"
      >
        <View style={screenStyles.column}>
          <MistakeFilters
            status={model.status}
            onStatusChange={model.setStatus}
            type={model.type}
            practiceType={model.practiceType}
            issueTypeKey={issueTypeKey}
            sourceLabelKey={sourceLabelKey}
            onOpenTypeFilter={showTypeFilter}
            onOpenSourceFilter={showSourceFilter}
          />
          {model.result === null ? (
            <View style={styles.statusSection}>
              <Loading testID="mistakes.loading" />
            </View>
          ) : model.result.kind === 'left' ? (
            <View style={styles.statusSection}>
              <ErrorState
                titleKey={mistakeErrorKey(model.result.error)}
                onRetry={model.refresh}
                testID="mistakes.error"
              />
            </View>
          ) : null}
        </View>
        {model.result?.kind === 'right' && (
          <FlatList
            style={styles.list}
            contentContainerStyle={[screenStyles.column, styles.listContent]}
            automaticallyAdjustsScrollIndicatorInsets={false}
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
              <MistakeCard
                item={item}
                typeKey={issueTypeKey(item.type)}
                sourceKey={sourceLabels[item.practiceType]}
                onPress={model.open}
              />
            )}
          />
        )}
      </ScreenWrapper>
    </>
  );
}
