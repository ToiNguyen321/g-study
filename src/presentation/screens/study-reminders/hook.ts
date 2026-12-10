import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { studyReminders } from '@/di/study-reminders';
import {
  defaultReminders,
  sameReminderScope,
} from '@/domain/reminders/reminders';
import type { ReminderSnapshot } from '@/domain/reminders/reminders';

/** Screen owns transient consent/loading/retry; the serial service owns persistent intent and OS scheduling. */
export function useStudyRemindersViewModel() {
  const navigation = useNavigation();
  const { profile, languageProfile, settings } = useLocalWorkspace();
  const scope = useMemo(
    () => ({ ownerId: profile.id, languageProfileId: languageProfile.id }),
    [profile.id, languageProfile.id],
  );
  const [snapshot, setSnapshot] = useState<ReminderSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [consent, setConsent] = useState(false);
  const [retries, setRetries] = useState(0);
  const attempts = useRef(0);
  const pending = useRef(false);
  const generation = useRef(0);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const token = ++generation.current;
    setSnapshot(null);
    setConsent(false);
    setFailed(false);
    return () => {
      mounted.current = false;
      generation.current = token + 1;
    };
  }, [scope]);
  const run = useCallback(async (action: () => Promise<ReminderSnapshot>) => {
    if (pending.current) return false;
    pending.current = true;
    const request = generation.current;
    setBusy(true);
    setFailed(false);
    try {
      const next = await action();
      if (mounted.current && request === generation.current) {
        setSnapshot(next);
        setFailed(next.pendingError);
        if (!next.pendingError) {
          attempts.current = 0;
          setRetries(0);
        }
      }
      return !next.pendingError;
    } catch {
      if (mounted.current && request === generation.current) {
        // Native failure may occur after intent persisted; read that intent instead of displaying a false success.
        const current = studyReminders.current().snapshot;
        if (current) setSnapshot(current);
        setFailed(true);
      }
      return false;
    } finally {
      pending.current = false;
      if (mounted.current && request === generation.current) setBusy(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void run(() => studyReminders.reconcile(scope, settings.uiLocale));
    }, [run, scope, settings.uiLocale]),
  );
  useEffect(
    () =>
      studyReminders.subscribe(() => {
        if (!mounted.current) return;
        const current = studyReminders.current();
        if (current.snapshot) setSnapshot(current.snapshot);
        if (current.error) setFailed(true);
      }),
    [],
  );
  const p =
    snapshot?.preferences && sameReminderScope(snapshot.preferences, scope)
      ? snapshot.preferences
      : defaultReminders(scope);
  function update(on: boolean) {
    return run(() =>
      studyReminders.update(scope, settings.uiLocale, {
        studyRemindersEnabled: on,
      }),
    );
  }
  return {
    snapshot,
    p,
    busy,
    failed,
    consent,
    retries,
    unsupported: snapshot?.permission === 'unsupported',
    denied: snapshot?.permission === 'denied',
    needsPermission: snapshot?.permission === 'notDetermined',
    back: navigation.goBack,
    toggle() {
      if (pending.current) return;
      if (p.studyRemindersEnabled) void update(false);
      else void update(true);
    },
    requestPermission: () => setConsent(true),
    cancelConsent: () => setConsent(false),
    async confirmConsent() {
      if (!consent || pending.current) return;
      setConsent(false);
      await update(true);
    },
    saveWindow: (startHour: number, endHour: number) =>
      run(() =>
        studyReminders.update(scope, settings.uiLocale, {
          studyReminderStartHour: startHour,
          studyReminderEndHour: endHour,
        }),
      ),
    retry() {
      if (pending.current || attempts.current >= 3) return;
      attempts.current++;
      setRetries(attempts.current);
      void run(() => studyReminders.reconcile(scope, settings.uiLocale));
    },
    async openSettings() {
      if (pending.current) return;
      try {
        await studyReminders.openSettings();
      } catch {
        if (mounted.current) setFailed(true);
      }
    },
  };
}
