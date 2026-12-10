import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import type { ReminderScope } from '@/domain/reminders/reminders';
import type { SampleAudioSource } from '@/domain/entities/audio/sample-audio';
import { localDayStart, shiftDay } from '@/domain/analytics/analytics';

/** Bounded current-version sources. Submitted owner records supply completion; drafts/opening never do. */
export async function readReminderSources(
  db: SqliteDatabase,
  scope: ReminderScope,
  now: Date,
): Promise<{ source: SampleAudioSource; completed: string[] }[]> {
  const start = localDayStart(now).toISOString(),
    end = shiftDay(now, 1).toISOString();
  const { rows } = await db.execute(
    `SELECT m.id AS material_id,m.content_version,s.id AS segment_id,s.text,
    (SELECT json_group_array(DISTINCT a.type) FROM practice_attempts a WHERE a.owner_id=m.owner_id AND a.material_id=m.id AND a.segment_id=s.id AND a.content_version=m.content_version AND a.status='submitted' AND a.deleted_at IS NULL AND a.updated_at>=? AND a.updated_at<?) AS completed
    FROM materials m JOIN segments s ON s.owner_id=m.owner_id AND s.material_id=m.id AND s.content_version=m.content_version AND s.deleted_at IS NULL
    WHERE m.owner_id=? AND m.language_profile_id=? AND m.deleted_at IS NULL AND m.archived=0
    ORDER BY m.updated_at DESC,m.id,s.order_index LIMIT 12`,
    [start, end, scope.ownerId, scope.languageProfileId],
  );
  return rows.map(row => {
    if (
      typeof row.material_id !== 'string' ||
      typeof row.segment_id !== 'string' ||
      typeof row.text !== 'string' ||
      typeof row.content_version !== 'number'
    )
      throw new Error('Invalid reminder source.');
    const completed: unknown = JSON.parse(
      typeof row.completed === 'string' ? row.completed : '[]',
    );
    return {
      source: {
        materialId: row.material_id,
        segmentId: row.segment_id,
        contentVersion: row.content_version,
        text: row.text,
      },
      completed: Array.isArray(completed)
        ? completed.filter((t): t is string => typeof t === 'string')
        : [],
    };
  });
}
