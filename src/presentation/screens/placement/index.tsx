import { View } from 'react-native';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { AssessmentClock } from '@/presentation/features/learning/assessment-clock';
import {
  AssessmentIntro,
  AssessmentWarning,
} from '@/presentation/features/learning/assessment-intro';
import { LearningQuestion } from '@/presentation/features/learning/question';
import { PlacementResult } from './components/result';
import { usePlacement } from './hook';
import { styles } from './styles';

/** Introduction, foreground-only question session and submitted result share one scoped ViewModel. */
export function PlacementScreen() {
  const m = usePlacement();
  const a = m.attempt;
  const active = !!a && !a.submittedAt && !m.invalidated;
  return (
    <>
      <Header
        titleKey="learning.testTitle"
        onBack={m.back}
        rightAction={
          <AssessmentClock
            milliseconds={m.elapsedMs}
            testID="placement.timer"
          />
        }
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="placement.screen"
        footer={
          m.loaded && !a && !m.invalidated ? (
            <Button
              t18n="learning.startTest"
              onPress={m.start}
              loading={m.busy}
              disabled={!m.available}
              testID="placement.start"
            />
          ) : active ? (
            <View style={styles.footer}>
              <View style={styles.progressRow}>
                <Text variant="caption" tone="secondary">{`${translate(
                  'learning.answered',
                )}: ${Object.keys(a?.answers ?? {}).length}/25`}</Text>
                <Text variant="caption" tone="secondary">{`${
                  m.index + 1
                }/25`}</Text>
              </View>
              <View style={styles.footerActions}>
                <View style={styles.previous}>
                  <Button
                    t18n="common.back"
                    variant="outline"
                    onPress={() => m.setIndex(m.index - 1)}
                    disabled={m.busy || m.index === 0}
                  />
                </View>
                <View style={styles.next}>
                  {m.index < 24 ? (
                    <Button
                      t18n="learning.next"
                      onPress={() => m.setIndex(m.index + 1)}
                      disabled={m.busy}
                    />
                  ) : (
                    <Button
                      t18n="learning.submit"
                      onPress={m.submit}
                      loading={m.busy}
                      testID="placement.submit"
                    />
                  )}
                </View>
              </View>
            </View>
          ) : undefined
        }
      >
        <Block gap="xl">
          {!m.loaded ? (
            <Loading />
          ) : m.invalidated ? (
            <Block gap="lg">
              <AssessmentWarning />
              <Text
                t18n="learning.invalidated"
                tone="error"
                accessibilityRole="alert"
              />
              <Button
                t18n="learning.retake"
                onPress={m.start}
                disabled={m.busy || !m.available}
              />
            </Block>
          ) : !a ? (
            <>
              <AssessmentIntro kind="placement" />
              {!m.available && <Text t18n="learning.preparing" />}
              {m.history.length > 0 && (
                <Block gap="md">
                  <Text t18n="learning.testHistory" variant="sectionTitle" />
                  {m.history.map(h => (
                    <Button
                      key={h.id}
                      text={`${h.startedAt.slice(0, 10)} · ${
                        h.result?.recommendation ??
                        translate('learning.notCounted')
                      }`}
                      onPress={() => m.viewHistory(h)}
                      variant="outline"
                    />
                  ))}
                </Block>
              )}
            </>
          ) : a.result ? (
            <PlacementResult
              attempt={a}
              busy={m.busy}
              available={m.available}
              onAccept={m.accept}
              onSelfSelect={m.selfSelect}
              onRetake={m.start}
            />
          ) : (
            <>
              <View
                style={styles.progressTrack}
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 1, max: 25, now: m.index + 1 }}
              >
                <View style={styles.progressFill(((m.index + 1) / 25) * 100)} />
              </View>
              <Text variant="label" tone="secondary">{`${translate(
                'learning.question',
              )} ${m.index + 1}/25`}</Text>
              <LearningQuestion
                key={a.definition.questions[m.index].id}
                question={a.definition.questions[m.index]}
                selected={a.answers[a.definition.questions[m.index].id]}
                onSelect={m.answer}
                disabled={m.busy}
              />
              <AssessmentWarning compact />
            </>
          )}
          {m.error && (
            <Block gap="sm">
              <Text
                t18n="learning.error"
                tone="error"
                accessibilityRole="alert"
              />
              <Button t18n="common.retry" onPress={m.retry} variant="outline" />
            </Block>
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
