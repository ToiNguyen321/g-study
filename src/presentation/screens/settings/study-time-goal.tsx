import { useRef, useState } from 'react';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Input } from '@/presentation/components/input';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useStudyGoalPreference } from '@/presentation/features/analytics/goal-settings';
import { useDiscardSettings } from './use-discard-settings';

export function StudyTimeGoalScreen() {
  const { profile, languageProfile } = useLocalWorkspace();
  return <StudyTimeGoalForm key={`${profile.id}:${languageProfile.id}`} />;
}

/** A null draft turns off the target while keeping study time tracking active. */
function StudyTimeGoalForm() {
  const goal = useStudyGoalPreference();
  const [draft, setDraft] = useState<string | null>();
  const [invalid, setInvalid] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const lastEnabledDraft = useRef<string | undefined>(undefined);
  const persisted = goal.minutes == null ? goal.minutes : String(goal.minutes);
  const value = draft === undefined ? persisted : draft;
  const dirty = draft !== undefined && draft !== persisted;
  const ready = !goal.loading && !goal.failed && persisted !== undefined;
  const back = useDiscardSettings(dirty, saving);

  function change(valueNext: string | null) {
    setDraft(valueNext);
    setSaved(false);
    setInvalid(false);
    setSaveFailed(false);
  }

  async function save() {
    if (!ready || !dirty || pending.current || value === undefined) return;
    const trimmed = value?.trim();
    const minutes = value === null ? null : Number(trimmed);
    if (
      minutes !== null &&
      (!/^\d+$/.test(trimmed ?? '') || minutes < 5 || minutes > 180)
    ) {
      setInvalid(true);
      return;
    }

    pending.current = true;
    setSaving(true);
    setSaveFailed(false);
    try {
      await goal.save(minutes);
      setDraft(undefined);
      setSaved(true);
    } catch {
      setSaveFailed(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <Header
        titleKey="analytics.dailyMinutes"
        onBack={back}
        testID="settings.minutes.header"
      />
      <ScreenWrapper
        scroll
        keyboardAware
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="settings.minutes.screen"
        footer={
          <Block gap="sm">
            {saveFailed && (
              <Text
                t18n="settings.minutes.saveError"
                tone="error"
                accessibilityRole="alert"
              />
            )}
            {saved && (
              <Text
                t18n="analytics.saved"
                tone="success"
                accessibilityLiveRegion="polite"
              />
            )}
            <Button
              t18n="settings.minutes.save"
              disabled={!ready || !dirty}
              loading={saving}
              onPress={save}
              testID="analytics.goal.save"
            />
          </Block>
        }
      >
        {goal.loading && <Loading />}
        {goal.failed && (
          <ErrorState
            titleKey="settings.minutes.loadError"
            onRetry={goal.retry}
            retryTestID="settings.minutes.retry"
          />
        )}
        {ready && (
          <Card>
            <Block gap="md">
              {value === null ? (
                <Text t18n="settings.minutes.offDescription" tone="secondary" />
              ) : (
                <>
                  <Input
                    labelKey="settings.minutes.field"
                    placeholderKey="settings.minutes.placeholder"
                    value={value ?? ''}
                    onChangeText={change}
                    keyboardType="number-pad"
                    disabled={saving}
                    errorKey={invalid ? 'analytics.goalError' : undefined}
                    testID="analytics.goal.input"
                  />
                  <Text
                    t18n="settings.minutes.range"
                    tone="secondary"
                    variant="caption"
                  />
                </>
              )}
              <Button
                t18n={
                  value === null
                    ? 'settings.minutes.enable'
                    : 'analytics.disableGoal'
                }
                variant="outline"
                onPress={() => {
                  // Toggling off is a draft, not a save. Restore what the user
                  // was editing instead of silently replacing it with persisted data.
                  if (value === null)
                    change(lastEnabledDraft.current ?? persisted ?? '20');
                  else {
                    lastEnabledDraft.current = value ?? '20';
                    change(null);
                  }
                }}
                disabled={saving}
                testID="analytics.goal.toggle"
              />
            </Block>
          </Card>
        )}
      </ScreenWrapper>
    </>
  );
}
