import { validAnalyticsBackup } from '../backup';

test('analytics backup rejects foreign scopes, future timestamps and inflated durations', () => {
  const profile = { id: 'profile', owner_id: 'owner' };
  const preference = {
    owner_id: 'owner',
    language_profile_id: 'profile',
    daily_minutes: 20,
    tracking_started_at: '2026-12-07T10:00:00Z',
  };
  const segment = {
    id: 'segment',
    owner_id: 'owner',
    language_profile_id: 'profile',
    activity: 'reading',
    material_id: null,
    content_version: null,
    started_at: '2026-12-07T10:00:00Z',
    ended_at: '2026-12-07T10:01:00Z',
    active_duration_ms: 60000,
    revision: 1,
    created_at: '2026-12-07T10:00:00Z',
    updated_at: '2026-12-07T10:01:00Z',
    last_checkpoint_at: '2026-12-07T10:01:00Z',
  };
  const data = {
    languageProfiles: [profile],
    studyPreferences: [preference],
    studySegments: [segment],
  };
  expect(validAnalyticsBackup(data, 'owner', '2026-12-07T11:00:00Z')).toBe(
    true,
  );
  for (const delta of [
    { owner_id: 'other' },
    { language_profile_id: 'other' },
    { active_duration_ms: 60001 },
    { ended_at: '2027-01-01T10:00:00Z' },
    { activity: 'settings' },
  ])
    expect(
      validAnalyticsBackup(
        { ...data, studySegments: [{ ...segment, ...delta }] },
        'owner',
        '2026-12-07T11:00:00Z',
      ),
    ).toBe(false);
  expect(
    validAnalyticsBackup(
      { languageProfiles: [profile], studyPreferences: [], studySegments: [] },
      'owner',
      '2026-12-07T11:00:00Z',
    ),
  ).toBe(true);
});
