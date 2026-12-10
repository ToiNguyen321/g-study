import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { ReminderOption } from './components/reminder-option';
import { useStudyRemindersViewModel } from './hook';

/** One reminder toggle and window; permission recovery appears only for enabled reminders. */
export function StudyRemindersScreen() {
  const m = useStudyRemindersViewModel();
  const enabled = m.p.studyRemindersEnabled;
  const statusKey = m.busy
    ? 'reminders.scheduling'
    : !enabled
    ? 'reminders.off'
    : m.failed || m.snapshot?.pendingError
    ? 'reminders.inactive'
    : m.denied || m.needsPermission
    ? 'reminders.permissionMissing'
    : 'reminders.active';
  return (
    <>
      <Header titleKey="reminders.title" onBack={m.back} />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="reminders.screen.root"
      >
        <Block gap="lg">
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
          {m.unsupported && (
            <Text t18n="reminders.unsupported" tone="secondary" />
          )}
          {m.snapshot && !m.unsupported && (
            <ReminderOption
              enabled={enabled}
              startHour={m.p.studyReminderStartHour}
              endHour={m.p.studyReminderEndHour}
              dailyLimit={m.p.studyReminderDailyLimit}
              busy={m.busy}
              statusKey={statusKey}
              onToggle={m.toggle}
              onSave={m.saveWindow}
              permissionAction={
                enabled && (m.denied || m.needsPermission) ? (
                  <Button
                    t18n={
                      m.denied
                        ? 'reminders.openSettings'
                        : 'reminders.grantPermission'
                    }
                    onPress={
                      m.denied
                        ? () => {
                            m.openSettings();
                          }
                        : m.requestPermission
                    }
                    disabled={m.busy}
                    testID={
                      m.denied
                        ? 'reminders.openSettings'
                        : 'reminders.requestPermission'
                    }
                  />
                ) : undefined
              }
            />
          )}
          {m.consent && (
            <Card testID="reminders.consent">
              <Block gap="md">
                <Text t18n="reminders.consentTitle" variant="sectionTitle" />
                <Text t18n="reminders.consentDescription" tone="secondary" />
                <Button
                  t18n="reminders.grantPermission"
                  onPress={() => {
                    m.confirmConsent();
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
          <Text
            t18n="reminders.criticalNote"
            tone="secondary"
            variant="caption"
            testID="reminders.critical"
          />
          {enabled && (
            <Text
              t18n="reminders.deliveryNote"
              tone="secondary"
              variant="caption"
            />
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
