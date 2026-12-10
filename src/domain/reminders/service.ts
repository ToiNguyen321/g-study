import { buildReminderPlan } from './planner';
import {
  defaultReminders,
  sameReminderScope,
  validateReminderPreferences,
} from './reminders';
import type {
  ReminderAdapter,
  ReminderPreferences,
  ReminderScope,
  ReminderSnapshot,
  ReminderContext,
  ReminderDestination,
} from './reminders';

type Patch = Partial<
  Pick<
    ReminderPreferences,
    'studyRemindersEnabled' | 'studyReminderStartHour' | 'studyReminderEndHour'
  >
>;
type ContextReader = (scope: ReminderScope) => Promise<ReminderContext>;
/** Serializes device scheduling and restore cancellation. No background JS, polling, due-count guesses or automatic permission requests. */
export function createStudyReminders(
  adapter: ReminderAdapter,
  readContext?: ContextReader,
  clock = () => new Date(),
) {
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
      const context =
        p.studyRemindersEnabled &&
        latest?.permission === 'granted' &&
        readContext
          ? await readContext(p)
          : undefined;
      const history = latest?.selections ?? [];
      return remember(
        await adapter.configure(
          p,
          buildReminderPlan(p, context, clock(), history),
        ),
      );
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
            : {
                ...defaultReminders(scope),
                studyRemindersEnabled:
                  state.preferences?.studyRemindersEnabled ?? true,
                studyReminderDailyLimit:
                  state.preferences?.studyReminderDailyLimit ?? 3,
              };
        return apply({ ...p, locale: locale === 'en' ? 'en' : 'vi' });
      }),
    update: (scope: ReminderScope, locale: string, patch: Patch) =>
      serial(async () => {
        const state = remember(await adapter.read());
        if (state.permission === 'unsupported') return state;
        const p =
          state.preferences && sameReminderScope(state.preferences, scope)
            ? state.preferences
            : {
                ...defaultReminders(scope),
                studyRemindersEnabled:
                  state.preferences?.studyRemindersEnabled ?? true,
                studyReminderDailyLimit:
                  state.preferences?.studyReminderDailyLimit ?? 3,
              };
        const next = {
          ...p,
          ...patch,
          revision: p.revision + 1,
          locale: locale === 'en' ? ('en' as const) : ('vi' as const),
        };
        validateReminderPreferences(next); // Validate before permission or persistent mutation.
        // Explicit consent can request OS permission even when fresh-install intent is already true.
        if (
          patch.studyRemindersEnabled === true &&
          state.permission === 'notDetermined'
        ) {
          await adapter.requestPermission();
          remember(await adapter.read());
        }
        return apply(next);
      }),
    /** Home supplies a live guard, rechecked by native adapter immediately before invocation. */
    autoRequest: (
      scope: ReminderScope,
      locale: string,
      eligible: () => boolean,
    ) =>
      serial(async () => {
        const state = remember(await adapter.read());
        const p =
          state.preferences && sameReminderScope(state.preferences, scope)
            ? state.preferences
            : {
                ...defaultReminders(scope),
                studyRemindersEnabled:
                  state.preferences?.studyRemindersEnabled ?? true,
                studyReminderDailyLimit:
                  state.preferences?.studyReminderDailyLimit ?? 3,
              };
        if (
          !eligible() ||
          !p.studyRemindersEnabled ||
          state.permission !== 'notDetermined' ||
          state.hasAutoRequestedStudyNotificationPermission
        )
          return state;
        await adapter.requestPermission(eligible, true);
        remember(await adapter.read());
        return apply({ ...p, locale: locale === 'en' ? 'en' : 'vi' });
      }),
    /** Called BEFORE restore begins, including same-owner restores. Failure must not be mistaken for cancellation. */
    disableForRestore: () =>
      serial(async () => {
        const state = remember(await adapter.read());
        if (state.permission === 'unsupported') return state;
        const p = state.preferences;
        return apply({
          ...defaultReminders(p ?? { ownerId: '', languageProfileId: '' }),
          studyRemindersEnabled: false,
          studyReminderDailyLimit: p?.studyReminderDailyLimit ?? 3,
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
        if (!p.studyRemindersEnabled) return 'today' as const;
        if (tap.target === 'today') return 'today' as const;
        if (!reviewSupported) return 'today' as const;
        // Re-read source/capability at tap time: deleted/version-changed materials never open stale exercises.
        const context = readContext ? await readContext(scope) : undefined;
        const candidate = context?.candidates.find(
          item =>
            item.target === tap.target &&
            item.materialId === tap.materialId &&
            item.segmentId === tap.segmentId &&
            item.contentVersion === tap.contentVersion,
        );
        if (!candidate) return 'today' as const;
        const destination: ReminderDestination = {
          target: candidate.target,
          materialId: candidate.materialId,
          segmentId: candidate.segmentId,
          contentVersion: candidate.contentVersion,
        };
        return destination;
      }),
    openSettings: () => serial(() => adapter.openSettings()),
  };
}
