import { bundledReminderHash } from './catalog-hash';
import bundled from '@/assets/study-reminders/reminder-content.vi.json';
import type { ReminderCatalog } from './catalog-state';
import { reminderCatalogChanges } from './catalog-state';
import { validateReminderCatalog } from './content';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import {
  assetsRoot,
  parseReminderDescriptor,
} from '@/domain/remote-updates/contract';
import type { ReminderDescriptor } from '@/domain/remote-updates/contract';
import type { RemoteTransport } from '@/domain/remote-updates/checker';

export type ReminderContentCache = {
  raw: string;
  descriptor: ReminderDescriptor;
};
export interface ReminderContentStore {
  read(): Promise<ReminderContentCache | null>;
  write(cache: ReminderContentCache, valid: () => boolean): Promise<void>;
}
/** Numeric semantic versions only: lexical ordering would incorrectly downgrade 1.10 to 1.9. */
export function compareCatalogVersion(a: string, b: string) {
  if (
    ![a, b].every(
      v =>
        /^\d+\.\d+\.\d+$/.test(v) &&
        v.split('.').every(n => Number.isSafeInteger(Number(n))),
    )
  )
    throw new Error('Invalid catalog version.');
  const left = a.split('.').map(Number),
    right = b.split('.').map(Number);
  for (let i = 0; i < 3; i++)
    if (left[i] !== right[i]) return Math.sign(left[i] - right[i]);
  return 0;
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid reminder catalog.');
  return value as Record<string, unknown>;
}
function text(value: unknown, base: string): string {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > 400 ||
    /[<>]/.test(value) ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value)
  )
    throw new Error('Invalid reminder text.');
  const vars = (s: string) =>
    [...s.matchAll(/\{([^}]+)\}/g)]
      .map(m => m[1])
      .sort()
      .join(',');
  if (vars(value) !== vars(base))
    throw new Error('Reminder placeholders changed.');
  return value;
}
/** Remote packs can change reviewed wording only. IDs, routing, predicates, priorities and delivery stay compiled in. */
export function parseReminderContent(
  raw: string,
  descriptor: ReminderDescriptor,
): ReminderCatalog {
  const d = parseReminderDescriptor(descriptor);
  const bytes = encodeUtf8(raw);
  if (!d || bytes.length !== d.byteLength || sha256Hex(bytes) !== d.sha256)
    throw new Error('Reminder integrity mismatch.');
  const root = object(JSON.parse(raw));
  if (
    root.schemaVersion !== 1 ||
    root.locale !== bundled.locale ||
    root.catalogVersion !== d.catalogVersion ||
    !Array.isArray(root.templates) ||
    root.templates.length !== d.templateCount ||
    root.templates.length !== bundled.templates.length
  )
    throw new Error('Incompatible reminder catalog.');
  compareCatalogVersion(d.catalogVersion, bundled.catalogVersion);
  const phrases = object(root.activityPhrases);
  if (
    Object.keys(phrases).sort().join() !==
    Object.keys(bundled.activityPhrases).sort().join()
  )
    throw new Error('Reminder activities changed.');
  const activityPhrases = { ...bundled.activityPhrases };
  for (const key of [
    'translation',
    'speaking',
    'listening',
    'review',
  ] as const) {
    const phrase = object(phrases[key]),
      base = bundled.activityPhrases[key];
    if (phrase.route !== base.route) throw new Error('Reminder route changed.');
    activityPhrases[key] = {
      ...base,
      invite: text(phrase.invite, base.invite),
      label: text(phrase.label, base.label),
    };
  }
  const input = new Map<string, Record<string, unknown>>();
  for (const rawTemplate of root.templates) {
    const t = object(rawTemplate);
    if (typeof t.id !== 'string' || input.has(t.id))
      throw new Error('Duplicate reminder ID.');
    input.set(t.id, t);
  }
  const templates = bundled.templates.map(base => {
    const t = input.get(base.id);
    if (!t) throw new Error('Reminder ID changed.');
    for (const key of [
      'scenario',
      'dayparts',
      'activities',
      'requires',
      'priority',
      'delivery',
      'routeKey',
    ] as const)
      if (JSON.stringify(t[key]) !== JSON.stringify(base[key]))
        throw new Error('Reminder policy changed.');
    const actionLabel = text(t.actionLabel, base.actionLabel);
    const phrase = Object.entries(activityPhrases).find(
      ([key]) => key === base.routeKey,
    )?.[1];
    if (phrase && phrase.label !== actionLabel)
      throw new Error('Reminder CTA mismatch.');
    return {
      ...base,
      title: text(t.title, base.title),
      body: text(t.body, base.body),
      actionLabel,
    };
  });
  return validateReminderCatalog({
    ...bundled,
    catalogVersion: d.catalogVersion,
    activityPhrases,
    templates,
  });
}
/** Joins the existing assets lifecycle. No manifest requests, polling, remote policy or new cadence. */
export function createReminderContentUpdates(
  store: ReminderContentStore,
  fetchText: RemoteTransport,
) {
  let generation = 0,
    controller: AbortController | undefined,
    flight: Promise<void> | undefined;
  let retryAt = 0;
  let failure: string | null = null;
  let loaded: Promise<void> | undefined,
    current: ReminderContentCache | null = null;
  const hydrate = () =>
    (loaded ??= (async () => {
      try {
        const saved = await store.read();
        if (!saved) return;
        const catalog = parseReminderContent(saved.raw, saved.descriptor);
        if (
          compareCatalogVersion(
            catalog.catalogVersion,
            bundled.catalogVersion,
          ) > 0
        ) {
          current = saved;
          reminderCatalogChanges.activate(catalog);
        }
      } catch {
        /* Reconstructible corrupt cache cannot block bundled offline reminders. */
      }
    })());
  return {
    hydrate,
    getSnapshot: () => ({ error: failure }),
    invalidate() {
      generation++;
      controller?.abort();
    },
    async refresh(descriptor: ReminderDescriptor | undefined) {
      await hydrate();
      if (!descriptor || flight) return flight;
      if (Date.now() < retryAt) return;
      const version = reminderCatalogChanges.current().catalogVersion;
      const comparison = compareCatalogVersion(
        descriptor.catalogVersion,
        version,
      );
      if (comparison < 0) return;
      if (comparison === 0) {
        if (
          descriptor.sha256 !==
          (current?.descriptor.sha256 ?? bundledReminderHash)
        ) {
          failure = 'versionConflict';
          throw new Error('Reminder version conflict.');
        }
        return;
      }
      const token = generation,
        abort = new AbortController();
      controller = abort;
      const valid = () => token === generation && !abort.signal.aborted;
      flight = (async () => {
        const raw = await fetchText(
          assetsRoot + descriptor.path,
          descriptor.byteLength,
          abort.signal,
        );
        const catalog = parseReminderContent(raw, descriptor);
        if (!valid()) return;
        const next = { raw, descriptor };
        await store.write(next, valid);
        if (!valid()) return;
        current = next;
        failure = null;
        retryAt = 0;
        reminderCatalogChanges.activate(catalog);
      })()
        .catch(error => {
          if (valid()) {
            failure = error instanceof Error ? error.message : 'unavailable';
            retryAt = Date.now() + 60000;
          }
          throw error;
        })
        .finally(() => {
          flight = undefined;
          if (controller === abort) controller = undefined;
        });
      return flight;
    },
  };
}
