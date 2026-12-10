import { parseReminderPreferences } from '../device-store';
const base = {
  ownerId: 'a',
  languageProfileId: 'b',
  revision: 0,
  locale: 'vi',
};
it.each([
  [false, false, false],
  [true, false, true],
  [false, true, true],
  [true, true, true],
])(
  'migrates legacy flags %s/%s preserving choice',
  (daily, review, enabled) => {
    const raw = {
      ...base,
      dailyStudyEnabled: daily,
      reviewEnabled: review,
      dailyStudyLocalTime: '20:00',
      reviewLocalTime: '19:30',
    };
    const migrated = parseReminderPreferences(raw);
    expect(migrated.studyRemindersEnabled).toBe(enabled);
    expect(migrated.studyReminderStartHour).toBe(8);
    expect(migrated.studyReminderEndHour).toBe(!daily && review ? 19 : 20);
    expect(parseReminderPreferences(migrated)).toEqual(migrated);
  },
);
it('uses true only without previous choice and supports single-flag legacy preferences', () => {
  expect(parseReminderPreferences(base).studyRemindersEnabled).toBe(true);
  expect(
    parseReminderPreferences({ ...base, dailyStudyEnabled: false })
      .studyRemindersEnabled,
  ).toBe(false);
  expect(
    parseReminderPreferences({ ...base, reviewEnabled: false })
      .studyRemindersEnabled,
  ).toBe(false);
  expect(
    parseReminderPreferences({ ...base, studyRemindersEnabled: false })
      .studyRemindersEnabled,
  ).toBe(false);
});
it('rejects corrupt settings without silently enabling and normalizes legacy quiet hours', () => {
  expect(() =>
    parseReminderPreferences({ ...base, studyRemindersEnabled: 'false' }),
  ).toThrow();
  expect(() =>
    parseReminderPreferences({ ...base, dailyStudyEnabled: 'false' }),
  ).toThrow();
  expect(() =>
    parseReminderPreferences({ ...base, studyReminderFrequency: 'spam' }),
  ).toThrow();
  expect(() =>
    parseReminderPreferences({ ...base, studyReminderLocalTime: '25:00' }),
  ).toThrow();
  expect(
    parseReminderPreferences({ ...base, dailyStudyLocalTime: '23:00' })
      .studyReminderEndHour,
  ).toBe(20);
});

it('migrates the previous single time once, keeps explicit windows and rejects corrupt/reversed/partial hour fields', () => {
  const migrated = parseReminderPreferences({
    ...base,
    studyRemindersEnabled: false,
    studyReminderLocalTime: '09:18',
  });
  expect(migrated.studyRemindersEnabled).toBe(false);
  expect(migrated.studyReminderStartHour).toBe(8);
  expect(migrated.studyReminderEndHour).toBe(9);
  expect(parseReminderPreferences(migrated)).toEqual(migrated);
  expect(parseReminderPreferences(base)).toEqual(
    expect.objectContaining({
      studyReminderStartHour: 8,
      studyReminderEndHour: 21,
    }),
  );
  const equal = parseReminderPreferences({
    ...base,
    studyReminderStartHour: 7,
    studyReminderEndHour: 7,
  });
  expect(equal.studyReminderStartHour).toBe(7);
  expect(equal.studyReminderEndHour).toBe(7);
  for (const patch of [
    { studyReminderStartHour: 12, studyReminderEndHour: 10 },
    { studyReminderStartHour: 8.5, studyReminderEndHour: 20 },
    { studyReminderStartHour: '8', studyReminderEndHour: 20 },
    { studyReminderStartHour: 8 },
  ])
    expect(() => parseReminderPreferences({ ...base, ...patch })).toThrow();
});

it.each([
  ['low', 1],
  ['moderate', 3],
  ['high', 3],
] as const)(
  'removes legacy %s frequency without raising a lower chosen limit',
  (frequency, limit) => {
    const migrated = parseReminderPreferences({
      ...base,
      studyReminderFrequency: frequency,
    });
    expect(migrated.studyReminderDailyLimit).toBe(limit);
    expect(migrated).not.toHaveProperty('studyReminderFrequency');
    expect(parseReminderPreferences(migrated)).toEqual(migrated);
  },
);
it('defaults to three automatic reminders and rejects invalid persisted daily limits', () => {
  expect(parseReminderPreferences(base).studyReminderDailyLimit).toBe(3);
  for (const limit of [0, 4, '3', 1.5, false])
    expect(() =>
      parseReminderPreferences({ ...base, studyReminderDailyLimit: limit }),
    ).toThrow();
});
