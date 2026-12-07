import { View } from 'react-native';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { ReminderOption } from './components/reminder-option';
import { useStudyRemindersViewModel } from './hook';
import { styles } from './styles';

/** Settings destination with explicit consent and live OS state; core study remains available when reminders fail. */
export function StudyRemindersScreen() {
  const m = useStudyRemindersViewModel();
  return (
    <>
      <Header titleKey="reminders.title" onBack={m.back} />
      <ScreenWrapper
        scroll
        keyboardAware
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="reminders.screen.root"
      >
        <Block gap="lg">
          <View style={styles.hero}>
            <View style={styles.badge}>
              <Icon name="repeat" tone="onSelected" size="lg" />
            </View>
            <Text t18n="reminders.headline" variant="screenTitle" />
            <Text t18n="reminders.intro" tone="secondary" />
            <View
              style={[styles.status, m.active && !m.failed && styles.active]}
            >
              <Text
                testID="reminders.status"
                variant="label"
                tone={m.active && !m.failed ? 'success' : 'secondary'}
                t18n={
                  m.busy
                    ? 'reminders.scheduling'
                    : m.unsupported
                    ? 'reminders.unsupported'
                    : m.denied
                    ? 'reminders.permissionDenied'
                    : m.failed || m.snapshot?.pendingError
                    ? 'reminders.inactive'
                    : m.active
                    ? 'reminders.active'
                    : 'reminders.off'
                }
              />
            </View>
          </View>
          {!m.snapshot && !m.failed && <Loading variant="skeleton" />}
          {m.failed && (
            <ErrorState
              variant="banner"
              titleKey="reminders.scheduleError"
              descriptionKey={
                m.retries >= 3
                  ? 'state.retryLimit'
                  : 'reminders.retryDescription'
              }
              onRetry={m.retry}
              retrying={m.busy}
              retryDisabled={m.retries >= 3}
              retryTestID="reminders.retry"
            />
          )}
          {m.denied && (
            <Card>
              <Block gap="md">
                <Text t18n="reminders.deniedDescription" tone="secondary" />
                <Button
                  t18n="reminders.openSettings"
                  onPress={() => {
                    void m.openSettings();
                  }}
                  disabled={m.busy}
                  testID="reminders.openSettings"
                />
              </Block>
            </Card>
          )}
          {m.consent && (
            <Card testID="reminders.consent">
              <Block gap="md">
                <Text t18n="reminders.consentTitle" variant="sectionTitle" />
                <Text t18n="reminders.consentDescription" tone="secondary" />
                <Button
                  t18n="reminders.allow"
                  onPress={() => {
                    void m.confirmConsent();
                  }}
                  loading={m.busy}
                  testID="reminders.consent.confirm"
                />
                <Button
                  t18n="common.cancel"
                  variant="outline"
                  onPress={m.cancelConsent}
                  disabled={m.busy}
                  testID="reminders.consent.cancel"
                />
              </Block>
            </Card>
          )}
          {m.snapshot && !m.unsupported && (
            <>
              <ReminderOption
                kind="study"
                enabled={m.p.dailyStudyEnabled}
                time={m.p.dailyStudyLocalTime}
                busy={m.busy}
                onToggle={() => m.toggle('study')}
                onSave={time => m.saveTime('study', time)}
              />
              <ReminderOption
                kind="review"
                enabled={m.p.reviewEnabled}
                time={m.p.reviewLocalTime}
                busy={m.busy}
                onToggle={() => m.toggle('review')}
                onSave={time => m.saveTime('review', time)}
              />
            </>
          )}
          {m.merged && (
            <Text
              t18n="reminders.merged"
              tone="secondary"
              testID="reminders.merged"
            />
          )}
          <Text t18n="reminders.privacy" tone="secondary" variant="bodySmall" />
          <Text
            t18n="reminders.osTiming"
            tone="secondary"
            variant="bodySmall"
          />
        </Block>
      </ScreenWrapper>
    </>
  );
}
