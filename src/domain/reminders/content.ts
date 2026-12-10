import { reminderCatalogChanges } from './catalog-state';
import bundled from '@/assets/study-reminders/reminder-content.vi.json';
import type { ReminderCandidate, ReminderContext } from './reminders';

const placeholders = [
  'activityInvite',
  'remainingMinutes',
  'studiedMinutes',
  'goalMinutes',
  'dueCount',
  'streakDays',
];
/** Validates the bundled author-approved catalog; unknown predicates fail closed at selection time. */
export function validateReminderCatalog(catalog: typeof bundled) {
  const ids = new Set<string>();
  if (
    catalog.schemaVersion !== 1 ||
    catalog.locale !== 'vi-VN' ||
    !catalog.catalogVersion
  )
    throw new Error('Invalid reminder catalog.');
  for (const t of catalog.templates) {
    if (
      ids.has(t.id) ||
      !t.id ||
      !t.title ||
      !t.body ||
      !t.actionLabel ||
      !Number.isFinite(t.priority) ||
      !['reminder', 'in_app_only'].includes(t.delivery)
    )
      throw new Error('Invalid reminder template.');
    ids.add(t.id);
    for (const match of `${t.title} ${t.body} ${t.actionLabel}`.matchAll(
      /\{([^}]+)\}/g,
    )) {
      if (!placeholders.includes(match[1]))
        throw new Error('Unknown reminder placeholder.');
    }
    if (t.routeKey !== 'today') {
      const phrase = Object.entries(catalog.activityPhrases).find(
        ([key]) => key === t.routeKey,
      )?.[1];
      if (
        !phrase ||
        phrase.label !== t.actionLabel ||
        !t.activities.includes(t.routeKey)
      )
        throw new Error('Invalid reminder route.');
    }
  }
  return catalog;
}
export const reminderCatalog = validateReminderCatalog(bundled);
export type ReminderCopy = {
  title: string;
  body: string;
  actionLabel: string;
  templateId: string;
  scenario: string;
};
/** Same-day committed facts remain valid while the app is closed: all learning is local.
 * Future days must use invitations, never reuse yesterday's progress/streak assertions.
 */
export function composeReminderCopy(
  context: ReminderContext,
  candidate: ReminderCandidate,
  at: Date,
  fresh: boolean,
  recentIds: readonly string[],
): ReminderCopy | null {
  const minutes = at.getHours() * 60 + at.getMinutes();
  const part =
    minutes < 690
      ? 'morning'
      : minutes < 840
      ? 'noon'
      : minutes < 1080
      ? 'afternoon'
      : 'evening';
  const remaining =
    context.goalMinutes === null
      ? 0
      : Math.max(0, context.goalMinutes - context.studiedMinutes);
  const predicates: Record<string, boolean> = {
    freshProgress: fresh,
    notStudiedToday: fresh && context.studiedToday === false,
    studiedToday: fresh && context.studiedToday === true,
    studiedYesterday: fresh && context.studiedYesterday,
    streakAtRisk:
      fresh && context.studiedToday === false && context.streakDays > 0,
    dueAvailable: fresh && context.dueCount > 0,
    remainingMinutes: fresh && remaining > 0,
  };
  const rank = [
    'streak_at_risk',
    'due_and_studied',
    'due',
    'evening_not_studied',
    'not_studied',
    'minutes_remaining',
    'regular_learning',
    'activity_suggestion',
    'safe_fallback',
  ];
  const templates = reminderCatalogChanges
    .current()
    .templates.filter(
      t =>
        t.delivery === 'reminder' &&
        t.activities.includes(candidate.target) &&
        t.routeKey === candidate.target &&
        t.dayparts.includes(part) &&
        (fresh ||
          ['activity_suggestion', 'safe_fallback'].includes(t.scenario)) &&
        t.requires.every(r => predicates[r] === true),
    );
  templates.sort(
    (a, b) =>
      rank.indexOf(a.scenario) - rank.indexOf(b.scenario) ||
      b.priority - a.priority ||
      a.id.localeCompare(b.id),
  );
  const first = templates[0];
  if (!first) return null;
  const pool = templates.filter(
    t => t.scenario === first.scenario && t.priority === first.priority,
  );
  const chosen = pool.find(t => !recentIds.includes(t.id)) ?? first;
  const phrase =
    reminderCatalogChanges.current().activityPhrases[candidate.target];
  const values: Record<string, string> = {
    activityInvite: phrase.invite,
    remainingMinutes: String(Math.ceil(remaining)),
    studiedMinutes: String(Math.floor(context.studiedMinutes)),
    goalMinutes: String(context.goalMinutes),
    dueCount: String(context.dueCount),
    streakDays: String(context.streakDays),
  };
  const render = (text: string) =>
    text.replace(/\{([^}]+)\}/g, (_match, key: string) => values[key]);
  const title = render(chosen.title),
    body = render(chosen.body);
  if (title.length > 120 || body.length > 400 || /[{}]/.test(title + body))
    return null;
  return {
    title,
    body,
    actionLabel: chosen.actionLabel,
    templateId: chosen.id,
    scenario: chosen.scenario,
  };
}
