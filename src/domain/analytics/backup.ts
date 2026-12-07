import { studyActivities } from './analytics';
/** Rejects foreign profiles, invalid wall-clock spans and unbounded/future duration before restore touches SQLite. */
export function validAnalyticsBackup(
  arrays: Record<string, Record<string, unknown>[]>,
  ownerId: string,
  exportedAt: string,
): boolean {
  const profiles = new Set(arrays.languageProfiles.map(p => p.id));
  const prefs = new Set<string>();
  const ids = new Set<string>();
  for (const row of arrays.studyPreferences ?? []) {
    if (
      row.owner_id !== ownerId ||
      typeof row.language_profile_id !== 'string' ||
      !profiles.has(row.language_profile_id) ||
      prefs.has(row.language_profile_id) ||
      (row.daily_minutes !== null &&
        (typeof row.daily_minutes !== 'number' ||
          !Number.isInteger(row.daily_minutes) ||
          row.daily_minutes < 5 ||
          row.daily_minutes > 180)) ||
      typeof row.tracking_started_at !== 'string' ||
      !Number.isFinite(Date.parse(row.tracking_started_at)) ||
      Date.parse(row.tracking_started_at) > Date.parse(exportedAt)
    )
      return false;
    prefs.add(row.language_profile_id);
  }
  for (const row of arrays.studySegments ?? []) {
    if (
      row.owner_id !== ownerId ||
      !profiles.has(row.language_profile_id) ||
      typeof row.id !== 'string' ||
      !row.id ||
      ids.has(row.id) ||
      !studyActivities.some(a => a === row.activity) ||
      typeof row.started_at !== 'string' ||
      typeof row.ended_at !== 'string' ||
      !Number.isFinite(Date.parse(row.started_at)) ||
      !Number.isFinite(Date.parse(row.ended_at)) ||
      Date.parse(row.ended_at) > Date.parse(exportedAt) ||
      typeof row.active_duration_ms !== 'number' ||
      !Number.isSafeInteger(row.active_duration_ms) ||
      row.active_duration_ms <= 0 ||
      row.active_duration_ms >
        Date.parse(row.ended_at) - Date.parse(row.started_at) ||
      typeof row.revision !== 'number' ||
      !Number.isSafeInteger(row.revision) ||
      row.revision < 1 ||
      row.created_at !== row.started_at ||
      row.updated_at !== row.ended_at ||
      row.last_checkpoint_at !== row.ended_at ||
      (row.content_version !== undefined &&
        row.content_version !== null &&
        (typeof row.content_version !== 'number' ||
          !Number.isSafeInteger(row.content_version) ||
          row.content_version < 1)) ||
      (row.attempt_id != null &&
        (typeof row.attempt_id !== 'string' ||
          !row.attempt_id ||
          (row.activity !== 'translation' && row.activity !== 'dictation'))) ||
      (row.material_id !== null && typeof row.material_id !== 'string')
    )
      return false;
    ids.add(row.id);
  }
  return true;
}
