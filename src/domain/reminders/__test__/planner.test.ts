import { buildReminderPlan } from '../planner';
import { defaultReminders } from '../reminders';
import { composeReminderCopy, reminderCatalog } from '../content';
import { dayKey } from '@/domain/analytics/analytics';
import { context, now, scope } from './fixtures';
const p = defaultReminders(scope);
it.each([1, 2, 3] as const)(
  'uses bounded dated %s slots with quiet hours and minimum spacing, staying within the chosen whole-hour window',
  dailyLimit => {
    const plan = buildReminderPlan(
      { ...p, studyReminderDailyLimit: dailyLimit },
      context(),
      now,
    );
    const groups = new Map<string, typeof plan>();
    for (const item of plan) {
      const day = dayKey(new Date(item.at));
      groups.set(day, [...(groups.get(day) ?? []), item]);
      expect(item.time >= '07:00' && item.time < '22:00').toBe(true);
    }
    for (const items of groups.values()) {
      expect(items.length).toBeLessThanOrEqual(dailyLimit);
      expect(items.some(item => item.time === '21:00')).toBe(true);
      for (let i = 1; i < items.length; i++)
        expect(items[i].at - items[i - 1].at).toBeGreaterThanOrEqual(7200000);
    }
    expect(new Set(plan.map(item => item.id)).size).toBe(plan.length);
    expect(plan.length).toBeLessThanOrEqual(21);
    expect(
      buildReminderPlan(
        { ...p, studyReminderDailyLimit: dailyLimit },
        context(),
        now,
        plan,
      ),
    ).toEqual(plan);
  },
);
it('uses the approved evening not-studied wording today, but future days only receive invitations', () => {
  const plan = buildReminderPlan(
    { ...p, studyReminderDailyLimit: 1 },
    context(),
    now,
  );
  expect(plan[0].title).toBe('Sắp hết ngày rồi mà vẫn chưa học!');
  expect(plan[0].body).toBe(
    'Chăm chỉ lên nào! Tiếng Anh không tự giỏi lên đâu. Thử một bài dịch ngắn ngay nào!',
  );
  expect(plan[0].actionLabel).toBe('Làm bài dịch');
  expect(
    plan
      .slice(1)
      .every(i =>
        ['activity_suggestion', 'safe_fallback'].includes(i.scenario),
      ),
  ).toBe(true);
});
it('never mistakes opening the app for learning; committed progress replaces the not-studied copy', () => {
  const before = buildReminderPlan(p, context(), now).filter(
    i => dayKey(new Date(i.at)) === dayKey(now),
  );
  expect(before.some(i => i.scenario.includes('not_studied'))).toBe(true);
  const after = buildReminderPlan(
    p,
    context({ studiedToday: true, studiedMinutes: 10 }),
    now,
  ).filter(i => dayKey(new Date(i.at)) === dayKey(now));
  expect(after.every(i => !i.scenario.includes('not_studied'))).toBe(true);
  expect(after.some(i => i.body.includes('10 phút'))).toBe(true);
});
it('stops today after goal completion, still allows real due, removes completed activities and skips unavailable sources', () => {
  const complete = context({ studiedToday: true, studiedMinutes: 20 });
  expect(
    buildReminderPlan(p, complete, now).some(
      i => dayKey(new Date(i.at)) === dayKey(now),
    ),
  ).toBe(false);
  const due = context({
    ...complete,
    dueCount: 3,
    candidates: [...complete.candidates, { target: 'review' }],
  });
  expect(
    buildReminderPlan(p, due, now)
      .filter(i => dayKey(new Date(i.at)) === dayKey(now))
      .every(i => i.target === 'review'),
  ).toBe(true);
  expect(buildReminderPlan(p, context({ candidates: [] }), now)).toEqual([]);
  const done = context({
    candidates: [{ ...complete.candidates[0], completedToday: true }],
  });
  expect(
    buildReminderPlan(p, done, now).some(
      i => dayKey(new Date(i.at)) === dayKey(now),
    ),
  ).toBe(false);
});
it('honors passed slots and spacing after changing the window, without refilling the day budget', () => {
  const evening = new Date(2026, 11, 10, 18, 0);
  const history = [8, 14, 17].map((hour, i) => ({
    id: String(i),
    at: new Date(2026, 11, 10, hour).getTime(),
    target: 'translation' as const,
    templateId: 'translate_translation',
    scenario: 'activity_suggestion',
  }));
  expect(
    buildReminderPlan(
      p,
      context({ capturedAt: evening.getTime() }),
      evening,
      history,
    ).some(i => dayKey(new Date(i.at)) === dayKey(evening)),
  ).toBe(false);
});
it.each(['translation', 'speaking', 'listening', 'review'] as const)(
  'renders catalog wording for %s across dayparts and progress scenarios',
  target => {
    for (const hour of [8, 12, 15, 20])
      for (const studiedToday of [false, true, null])
        for (const dueCount of [0, 4]) {
          const at = new Date(2026, 11, 10, hour);
          const c = context({
            studiedToday,
            studiedMinutes: studiedToday ? 10 : 0,
            dueCount,
            streakDays: 3,
          });
          const copy = composeReminderCopy(
            c,
            { target },
            at,
            studiedToday !== null,
            [],
          );
          expect(copy).not.toBeNull();
          const template = reminderCatalog.templates.find(
            t => t.id === copy?.templateId,
          )!;
          expect(copy?.title).toBe(template.title);
          expect(copy?.actionLabel).toBe(template.actionLabel);
          expect(copy?.body).not.toMatch(/[{}]/);
          if (studiedToday)
            expect(copy?.scenario.includes('not_studied')).toBe(false);
          if (studiedToday === null)
            expect(['activity_suggestion', 'safe_fallback']).toContain(
              copy?.scenario,
            );
        }
  },
);

it.each([
  [7, 7],
  [8, 9],
  [8, 10],
  [12, 16],
  [8, 21],
])(
  'keeps %s–%s inclusive, uses whole hours and reduces slots for short windows',
  (startHour, endHour) => {
    const early = new Date(2026, 11, 10, 6);
    const plan = buildReminderPlan(
      {
        ...p,
        studyReminderStartHour: startHour,
        studyReminderEndHour: endHour,
        studyReminderDailyLimit: 3,
      },
      context({ capturedAt: early.getTime() }),
      early,
    );
    const day = plan.filter(
      item => dayKey(new Date(item.at)) === dayKey(early),
    );
    expect(day.length).toBeGreaterThan(0);
    expect(day.length).toBeLessThanOrEqual(
      Math.min(3, Math.floor((endHour - startHour) / 2) + 1),
    );
    for (const item of plan) {
      const date = new Date(item.at);
      expect(date.getHours()).toBeGreaterThanOrEqual(startHour);
      expect(date.getHours()).toBeLessThanOrEqual(endHour);
      expect(date.getMinutes()).toBe(0);
    }
    for (let i = 1; i < day.length; i++)
      expect(day[i].at - day[i - 1].at).toBeGreaterThanOrEqual(7200000);
    if (startHour === endHour) expect(day).toHaveLength(1);
  },
);
