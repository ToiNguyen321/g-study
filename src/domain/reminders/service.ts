import {
  buildReminderPlan,
  defaultReminders,
  sameReminderScope,
} from './reminders';
import type {
  ReminderAdapter,
  ReminderPreferences,
  ReminderScope,
  ReminderSnapshot,
} from './reminders';

type Patch = Partial<
  Pick<
    ReminderPreferences,
    | 'dailyStudyEnabled'
    | 'dailyStudyLocalTime'
    | 'reviewEnabled'
    | 'reviewLocalTime'
  >
>;
/** Serializes device scheduling and restore cancellation. No background JS, polling, due-count guesses or automatic permission requests. */
export function createStudyReminders(adapter: ReminderAdapter) {
  let tail: Promise<unknown> = Promise.resolve();
  let latest: ReminderSnapshot | null = null;
  let failure: unknown = null;
  const listeners = new Set<() => void>();
  function serial<T>(action: () => Promise<T>): Promise<T> {
    const task = tail.then(action);
    tail = task.then(
      () => undefined,
      () => undefined,
    );
    return task.then(
      value => {
        failure = null;
        listeners.forEach(listener => listener());
        return value;
      },
      cause => {
        failure = cause;
        listeners.forEach(listener => listener());
        throw cause;
      },
    );
  }
  function remember(next: ReminderSnapshot) {
    latest = next;
    return next;
  }
  async function apply(p: ReminderPreferences) {
    try {
      return remember(await adapter.configure(p, buildReminderPlan(p)));
    } catch (cause) {
      // A scheduler may fail after durable intent was saved. Preserve that distinction for the UI.
      try {
        remember(await adapter.read());
      } catch {
        /* Keep the original scheduler error; a later explicit retry can read again. */
      }
      throw cause;
    }
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    current: () => ({ snapshot: latest, error: failure }),
    read: () => serial(async () => remember(await adapter.read())),
    reconcile: (scope: ReminderScope, locale: string) =>
      serial(async () => {
        const state = remember(await adapter.read());
        if (state.permission === 'unsupported') return state;
        const p =
          state.preferences && sameReminderScope(state.preferences, scope)
            ? state.preferences
            : defaultReminders(scope);
        return apply({ ...p, locale: locale === 'en' ? 'en' : 'vi' });
      }),
    update: (scope: ReminderScope, locale: string, patch: Patch) =>
      serial(async () => {
        const state = remember(await adapter.read());
        if (state.permission === 'unsupported') return state;
        const p =
          state.preferences && sameReminderScope(state.preferences, scope)
            ? state.preferences
            : defaultReminders(scope);
        const next = {
          ...p,
          ...patch,
          revision: p.revision + 1,
          locale: locale === 'en' ? ('en' as const) : ('vi' as const),
        };
        buildReminderPlan(next); // Validate before permission or persistent mutation.
        const enabling =
          (patch.dailyStudyEnabled === true && !p.dailyStudyEnabled) ||
          (patch.reviewEnabled === true && !p.reviewEnabled);
        if (enabling && state.permission !== 'granted') {
          const permission =
            state.permission === 'notDetermined'
              ? await adapter.requestPermission()
              : state.permission;
          if (permission !== 'granted') return remember(await adapter.read());
        }
        return apply(next);
      }),
    /** Called BEFORE restore begins, including same-owner restores. Failure must not be mistaken for cancellation. */
    disableForRestore: () =>
      serial(async () => {
        const state = remember(await adapter.read());
        if (state.permission === 'unsupported') return state;
        const p = state.preferences;
        return apply({
          ...defaultReminders(p ?? { ownerId: '', languageProfileId: '' }),
          revision: (p?.revision ?? 0) + 1,
        });
      }),
    consumeTap: (scope: ReminderScope, reviewSupported: boolean) =>
      serial(async () => {
        const tap = await adapter.takeTap();
        if (!tap) return null;
        const state = remember(await adapter.read());
        const p = state.preferences;
        if (
          !p ||
          !sameReminderScope(tap, scope) ||
          !sameReminderScope(p, scope) ||
          tap.revision !== p.revision ||
          state.permission !== 'granted'
        )
          return 'today' as const;
        const allowed = buildReminderPlan(p).some(
          item => item.target === tap.target,
        );
        return allowed &&
          (tap.openReview || tap.target === 'review') &&
          reviewSupported
          ? ('review' as const)
          : ('today' as const);
      }),
    openSettings: () => serial(() => adapter.openSettings()),
  };
}
