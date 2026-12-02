import type { StaticScreenProps } from '@react-navigation/native';
import { View } from 'react-native';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { mistakeErrorKey } from '@/presentation/utils/mistake-error';

import { useMistakeDetailViewModel } from './hook';
import { styles } from './styles';

export function MistakeDetailScreen({
  route,
}: StaticScreenProps<{ mistakeId: string }>) {
  const mistakeId = route.params?.mistakeId ?? '';
  return <MistakeDetailContent key={mistakeId} mistakeId={mistakeId} />;
}

function MistakeDetailContent({ mistakeId }: { mistakeId: string }) {
  const model = useMistakeDetailViewModel(mistakeId);
  const { mistake } = model;

  return (
    <>
      <Header
        titleKey="mistakes.detailTitle"
        onBack={model.goBack}
        testID="mistake.detail.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="mistake.detail.root"
      >
        {model.result === null ? (
          <Loading testID="mistake.detail.loading" />
        ) : model.result.kind === 'left' ? (
          <ErrorState
            titleKey={mistakeErrorKey(model.result.error)}
            onRetry={model.reload}
            testID="mistake.detail.error"
          />
        ) : (
          mistake && (
            <Block gap="lg">
              <Block gap="xs">
                <Text
                  t18n={`translation.issue.${mistake.type}` as TranslationKey}
                  variant="sectionTitle"
                />
                <Text
                  t18n={
                    mistake.status === 'open'
                      ? 'mistakes.status.open'
                      : 'mistakes.status.resolved'
                  }
                  variant="label"
                  testID="mistake.detail.status"
                />
                <Text variant="caption" tone="secondary">
                  {`${translate(
                    `mistakes.source.${mistake.practiceType}` as TranslationKey,
                  )} · ${mistake.materialTitle} · ${new Date(
                    mistake.createdAt,
                  ).toLocaleString('vi-VN')}`}
                </Text>
              </Block>
              <Card>
                <Block gap="md">
                  <Block gap="xs">
                    <Text t18n="mistakes.reference" variant="label" />
                    <Text testID="mistake.detail.reference">
                      {mistake.referenceText}
                    </Text>
                  </Block>
                  {mistake.original ? (
                    <Block gap="xs">
                      <Text t18n="mistakes.original" variant="label" />
                      <Text testID="mistake.detail.original">
                        {mistake.original}
                      </Text>
                    </Block>
                  ) : null}
                  {mistake.userAnswer &&
                  mistake.userAnswer !== mistake.original ? (
                    <Block gap="xs">
                      <Text t18n="mistakes.userAnswer" variant="label" />
                      <Text>{mistake.userAnswer}</Text>
                    </Block>
                  ) : null}
                  {mistake.correction ? (
                    <Block gap="xs">
                      <Text t18n="mistakes.correction" variant="label" />
                      <Text testID="mistake.detail.correction">
                        {mistake.correction}
                      </Text>
                    </Block>
                  ) : null}
                  {mistake.explanation ? (
                    <Block gap="xs">
                      <Text t18n="mistakes.explanation" variant="label" />
                      <Text testID="mistake.detail.explanation">
                        {mistake.explanation}
                      </Text>
                    </Block>
                  ) : null}
                </Block>
              </Card>
              <Button
                t18n="mistakes.viewAttempt"
                variant="outline"
                onPress={model.viewAttempt}
                disabled={model.saving}
                testID="mistake.detail.viewAttempt"
              />
              {model.mutationError && (
                <Text
                  t18n={mistakeErrorKey(model.mutationError)}
                  tone="error"
                  accessibilityRole="alert"
                />
              )}
              <View style={styles.actions}>
                <Button
                  t18n={
                    mistake.status === 'open'
                      ? 'mistakes.resolve'
                      : 'mistakes.reopen'
                  }
                  loading={model.saving}
                  onPress={model.toggleStatus}
                  testID="mistake.detail.toggleStatus"
                />
                {mistake.canRetry && (
                  <Button
                    t18n="mistakes.retry"
                    variant="outline"
                    disabled={model.saving}
                    onPress={model.retryPractice}
                    testID="mistake.detail.retry"
                  />
                )}
              </View>
              {!mistake.canRetry && (
                <Text
                  t18n="mistakes.retryUnavailable"
                  tone="secondary"
                  testID="mistake.detail.retryUnavailable"
                />
              )}
            </Block>
          )
        )}
      </ScreenWrapper>
    </>
  );
}
