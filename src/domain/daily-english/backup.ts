import { parseDailyItem, parseDailyRotation, validLocalDate } from './content';
/** Optional F08 extension: validate scope, uniqueness and bounded snapshots. No remote cache/job is exported. */
export function validDailyBackup(
  data: Record<string, Record<string, unknown>[]>,
): boolean {
  try {
    const profiles = new Set(data.languageProfiles.map(p => p.id));
    for (const key of ['dailyEnglishPreferences', 'dailyEnglishSnapshots']) {
      const seen = new Set<string>(),
        counts = new Map<unknown, number>();
      for (const row of data[key] ?? []) {
        if (!profiles.has(row.language_profile_id)) return false;
        const id = JSON.stringify([
          row.owner_id,
          row.language_profile_id,
          key === 'dailyEnglishSnapshots' ? row.local_date : 'preferences',
        ]);
        if (seen.has(id)) return false;
        seen.add(id);
        if (key === 'dailyEnglishPreferences') {
          if (
            ![0, 1].includes(Number(row.enabled)) ||
            ![0, 1].includes(Number(row.show_translation)) ||
            typeof row.enabled !== 'number' ||
            typeof row.show_translation !== 'number'
          )
            return false;
          if (typeof row.rotation !== 'string') return false;
          parseDailyRotation(row.rotation);
        } else {
          if (
            !validLocalDate(row.local_date) ||
            typeof row.snapshot !== 'string' ||
            row.snapshot.length > 4000
          )
            return false;
          const item = JSON.parse(row.snapshot);
          parseDailyItem(item);
          if (item.localDate !== row.local_date) return false;
          const count = (counts.get(row.language_profile_id) ?? 0) + 1;
          counts.set(row.language_profile_id, count);
          if (count > 366) return false;
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}
