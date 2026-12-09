import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import type { MaterialScope } from '@/domain/entities/material/material';
import { assertLearningScope } from '@/data/repositories/learning/placement';
import {
  defaultDailyPreferences,
  parseDailyItem,
  parseDailyRotation,
  parseDailyPack,
  selectDaily,
  validLocalDate,
} from '@/domain/daily-english/content';
import type { DailyPack, DailySnapshot } from '@/domain/daily-english/content';
import type { DailyRepository } from '@/domain/daily-english/service';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';

/** Official cache is device-local; immutable date snapshots and preferences belong to owner/profile and F08. */
export function createDailyRepository(db: SqliteDatabase): DailyRepository {
  const params = (scope: MaterialScope) => [
    scope.ownerId,
    scope.languageProfileId,
  ];
  return {
    async preferences(scope) {
      const { rows } = await db.execute(
        'SELECT enabled,show_translation FROM daily_english_preferences WHERE owner_id=? AND language_profile_id=?',
        params(scope),
      );
      const r = rows[0];
      return r
        ? {
            enabled: r.enabled === 1,
            showTranslation: r.show_translation === 1,
          }
        : { ...defaultDailyPreferences };
    },
    async setPreferences(scope, patch) {
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        await tx.execute(
          'INSERT OR IGNORE INTO daily_english_preferences(owner_id,language_profile_id) VALUES(?,?)',
          params(scope),
        );
        for (const [key, column] of [
          ['enabled', 'enabled'],
          ['showTranslation', 'show_translation'],
        ] as const) {
          if (patch[key] !== undefined)
            await tx.execute(
              `UPDATE daily_english_preferences SET ${column}=? WHERE owner_id=? AND language_profile_id=?`,
              [Number(patch[key]), ...params(scope)],
            );
        }
      });
    },
    async cached() {
      const { rows } = await db.execute(
        'SELECT raw,sha256 FROM daily_english_cache WHERE singleton=1',
      );
      const r = rows[0];
      if (!r) return null;
      try {
        if (
          typeof r.raw !== 'string' ||
          sha256Hex(encodeUtf8(r.raw)) !== r.sha256
        )
          return null;
        return { pack: parseDailyPack(r.raw), hash: String(r.sha256) };
      } catch {
        return null;
      }
    },
    async install(raw, descriptor, scope, valid) {
      parseDailyPack(raw, descriptor);
      await db.transaction(async tx => {
        if (!valid()) throw new Error('canceled');
        await assertLearningScope(tx, scope);
        const { rows } = await tx.execute(
          'SELECT raw,sha256 FROM daily_english_cache WHERE singleton=1',
        );
        if (rows[0]) {
          let previous: DailyPack | undefined;
          try {
            if (
              typeof rows[0].raw === 'string' &&
              sha256Hex(encodeUtf8(rows[0].raw)) === rows[0].sha256
            )
              previous = parseDailyPack(rows[0].raw);
          } catch {
            /* Repair reconstructible corruption only. */
          }
          if (
            previous &&
            (previous.version > descriptor.version ||
              (previous.version === descriptor.version &&
                rows[0].sha256 !== descriptor.sha256))
          )
            throw new Error('dailyVersionConflict');
        }
        await tx.execute(
          'INSERT INTO daily_english_cache(singleton,raw,sha256) VALUES(1,?,?) ON CONFLICT(singleton) DO UPDATE SET raw=excluded.raw,sha256=excluded.sha256',
          [raw, descriptor.sha256],
        );
        if (!valid()) throw new Error('canceled');
      });
    },
    async today(scope, date, level, pack, valid) {
      let result: DailySnapshot | null = null;
      await db.transaction(async tx => {
        if (!valid()) throw new Error('canceled');
        await assertLearningScope(tx, scope);
        const { rows } = await tx.execute(
          'SELECT local_date,snapshot FROM daily_english_snapshots WHERE owner_id=? AND language_profile_id=? ORDER BY local_date DESC',
          params(scope),
        );
        const history = rows.map(r => {
          if (typeof r.snapshot !== 'string' || !validLocalDate(r.local_date))
            throw new Error('invalidDailySnapshot');
          return {
            ...parseDailyItem(JSON.parse(r.snapshot)),
            localDate: r.local_date,
          };
        });
        const stored = await tx.execute(
          'SELECT rotation FROM daily_english_preferences WHERE owner_id=? AND language_profile_id=?',
          params(scope),
        );
        const usage = parseDailyRotation(
          String(stored.rows[0]?.rotation ?? '{}'),
        );
        result = selectDaily(pack, date, level, history, usage);
        if (result) {
          const rotation = Object.fromEntries(
            pack.items.flatMap(i =>
              i.id === result!.id
                ? [
                    [
                      i.id,
                      Object.prototype.hasOwnProperty.call(usage, i.id) &&
                      usage[i.id] > date
                        ? usage[i.id]
                        : date,
                    ],
                  ]
                : Object.prototype.hasOwnProperty.call(usage, i.id)
                ? [[i.id, usage[i.id]]]
                : [],
            ),
          );
          await tx.execute(
            'INSERT INTO daily_english_preferences(owner_id,language_profile_id,rotation) VALUES(?,?,?) ON CONFLICT(owner_id,language_profile_id) DO UPDATE SET rotation=excluded.rotation',
            [...params(scope), JSON.stringify(rotation)],
          );
        }
        if (result)
          await tx.execute(
            'INSERT OR IGNORE INTO daily_english_snapshots(owner_id,language_profile_id,local_date,snapshot) VALUES(?,?,?,?)',
            [...params(scope), date, JSON.stringify(result)],
          );
        // Keep today's snapshot even after a backwards clock change; trim only this feature's history.
        await tx.execute(
          'DELETE FROM daily_english_snapshots WHERE owner_id=? AND language_profile_id=? AND local_date<>? AND local_date NOT IN (SELECT local_date FROM daily_english_snapshots WHERE owner_id=? AND language_profile_id=? AND local_date<>? ORDER BY local_date DESC LIMIT 365)',
          [...params(scope), date, ...params(scope), date],
        );
        if (!valid()) throw new Error('canceled');
      });
      return result;
    },
  };
}
