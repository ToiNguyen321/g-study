import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import { createSqliteMaterialRepository } from '@/data/repositories/material/sqlite-material-repository';
import type { MaterialScope } from '@/domain/entities/material/material';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { createLibrary } from '@/domain/use-cases/material/library';

const seedKey = 'first-english-lesson-v1';
const sourceText =
  'Every morning, I take a short walk before work. It helps me clear my mind and feel ready for the day. I try to notice one new thing along the way. A small habit can make a big difference.';

/** Creates the sample and its sentence graph atomically, or reuses the untouched identity. */
export async function openSampleMaterial(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
) {
  try {
    let materialId: string | undefined;
    await database.transaction(async tx => {
      const profile = await tx.execute(
        `SELECT profile.target_language, profile.explanation_language FROM language_profiles profile
         JOIN app_settings settings ON settings.owner_id = profile.owner_id AND settings.active_language_profile_id = profile.id
         WHERE profile.owner_id = ? AND profile.id = ? AND profile.deleted_at IS NULL AND settings.deleted_at IS NULL`,
        [scope.ownerId, scope.languageProfileId],
      );
      if (
        profile.rows[0]?.target_language !== 'en' ||
        profile.rows[0]?.explanation_language !== 'vi'
      )
        throw new Error('Unsupported language profile.');
      const existing = await tx.execute(
        'SELECT id, deleted_at, archived FROM materials WHERE owner_id = ? AND language_profile_id = ? AND seed_key = ?',
        [scope.ownerId, scope.languageProfileId, seedKey],
      );
      if (existing.rows[0]) {
        const row = existing.rows[0];
        if (
          row.deleted_at !== null ||
          row.archived !== 0 ||
          typeof row.id !== 'string'
        )
          throw new Error('Sample is unavailable.');
        materialId = row.id;
        return;
      }
      const adapter: SqliteDatabase = {
        execute: (sql, params) => tx.execute(sql, params),
        transaction: work => work(tx),
      };
      const library = createLibrary(
        createSqliteMaterialRepository(adapter, scope, now),
        englishLanguageProcessor,
      );
      const result = await library.save(
        { title: 'Bài đọc đầu tiên', sourceText, tags: [] },
        null,
      );
      if (result.kind === 'left') throw result.error;
      materialId = result.value.id;
      await tx.execute(
        'UPDATE materials SET seed_key = ? WHERE owner_id = ? AND language_profile_id = ? AND id = ?',
        [seedKey, scope.ownerId, scope.languageProfileId, materialId],
      );
    });
    if (!materialId) throw new Error('Sample was not created.');
    return { kind: 'right' as const, value: materialId };
  } catch (cause) {
    return {
      kind: 'left' as const,
      error: { code: 'storage' as const, cause },
    };
  }
}
