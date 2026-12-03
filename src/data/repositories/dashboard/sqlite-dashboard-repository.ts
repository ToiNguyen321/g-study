import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import { optionalText } from '@/data/mappers/vocabulary/vocabulary-mapper';
import { dashboardFailure } from '@/domain/entities/dashboard/dashboard';
import type {
  ContinueReadingSummary,
  DashboardResult,
  RecentAttemptItem,
  TodaySummary,
} from '@/domain/entities/dashboard/dashboard';
import type { MaterialScope } from '@/domain/entities/material/material';
import { mistakePracticeTypes } from '@/domain/entities/mistake/mistake';
import type { DashboardRepository } from '@/domain/repositories/dashboard-repository';

function success<T>(value: T) {
  return { kind: 'right', value } as const;
}

export function createSqliteDashboardRepository(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
): DashboardRepository {
  const { ownerId, languageProfileId } = scope;

  async function readTargetLanguage() {
    const {
      rows: [profile],
    } = await database.execute(
      `SELECT target_language FROM language_profiles
       WHERE owner_id = ? AND id = ? AND deleted_at IS NULL`,
      [ownerId, languageProfileId],
    );
    return profile ? readerText(profile, 'target_language') : null;
  }

  async function readActiveVocabularyCount() {
    const {
      rows: [row],
    } = await database.execute(
      `SELECT count(*) AS total FROM vocabulary
       WHERE owner_id = ? AND language_profile_id = ? AND archived = 0 AND deleted_at IS NULL`,
      [ownerId, languageProfileId],
    );
    return row ? readerInteger(row, 'total') : 0;
  }

  async function readRecentAttempts(
    limit: number,
  ): Promise<RecentAttemptItem[]> {
    const { rows } = await database.execute(
      `SELECT a.id, a.type, a.material_id, m.title AS material_title, a.segment_id, a.updated_at,
              (SELECT s.score FROM assessments s
               WHERE s.owner_id = a.owner_id AND s.attempt_id = a.id
               ORDER BY s.created_at DESC, s.id DESC LIMIT 1) AS latest_score
       FROM practice_attempts a
       JOIN practice_sessions p ON p.owner_id = a.owner_id AND p.id = a.session_id
       JOIN materials m ON m.owner_id = a.owner_id AND m.id = a.material_id
       WHERE a.owner_id = ? AND p.language_profile_id = ?
         AND a.status = 'submitted' AND a.deleted_at IS NULL
       ORDER BY a.updated_at DESC, a.id DESC LIMIT ?`,
      [ownerId, languageProfileId, limit],
    );
    return rows.map(row => {
      const type = mistakePracticeTypes.find(item => item === row.type);
      if (!type) throw new Error('Invalid attempt type.');
      const rawScore = row.latest_score;
      const score =
        typeof rawScore === 'number' && Number.isFinite(rawScore)
          ? rawScore
          : null;
      return {
        id: readerText(row, 'id'),
        type,
        materialId: readerText(row, 'material_id'),
        materialTitle: readerText(row, 'material_title'),
        segmentId: readerText(row, 'segment_id'),
        updatedAt: readerText(row, 'updated_at'),
        score,
      };
    });
  }

  return {
    async today(): Promise<DashboardResult<TodaySummary>> {
      try {
        const targetLanguage = await readTargetLanguage();
        if (!targetLanguage) return dashboardFailure('notFound');

        const nowIso = now().toISOString();
        const {
          rows: [dueRow],
        } = await database.execute(
          `SELECT count(*) AS due_count FROM active_review_cards
           WHERE owner_id = ? AND language_profile_id = ? AND due_at <= ?`,
          [ownerId, languageProfileId, nowIso],
        );
        const dueCardsCount = dueRow ? readerInteger(dueRow, 'due_count') : 0;
        const activeVocabularyCount = await readActiveVocabularyCount();

        // Prefer the most recently updated active material that has progress, or fallback to latest active material.
        const {
          rows: [materialRow],
        } = await database.execute(
          `SELECT m.id AS material_id, m.title AS material_title, m.content_version,
                  COALESCE(rp.segment_id, first_seg.id) AS segment_id,
                  COALESCE(prog_seg.order_index, first_seg.order_index) AS order_index,
                  (SELECT count(*) FROM segments seg
                   WHERE seg.owner_id = m.owner_id AND seg.material_id = m.id
                     AND seg.content_version = m.content_version AND seg.deleted_at IS NULL) AS total_sentences
           FROM materials m
           JOIN segments first_seg ON first_seg.owner_id = m.owner_id AND first_seg.material_id = m.id
             AND first_seg.content_version = m.content_version AND first_seg.order_index = 0
             AND first_seg.deleted_at IS NULL
           LEFT JOIN reading_progress rp ON rp.owner_id = m.owner_id AND rp.material_id = m.id
             AND rp.content_version = m.content_version AND rp.deleted_at IS NULL
           LEFT JOIN segments prog_seg ON prog_seg.owner_id = rp.owner_id AND prog_seg.material_id = rp.material_id
             AND prog_seg.content_version = rp.content_version AND prog_seg.id = rp.segment_id
             AND prog_seg.deleted_at IS NULL
           WHERE m.owner_id = ? AND m.language_profile_id = ? AND m.archived = 0 AND m.deleted_at IS NULL
           ORDER BY COALESCE(rp.updated_at, m.updated_at) DESC, m.id DESC LIMIT 1`,
          [ownerId, languageProfileId],
        );

        let continueReading: ContinueReadingSummary | null = null;
        if (materialRow && optionalText(materialRow, 'segment_id')) {
          continueReading = {
            materialId: readerText(materialRow, 'material_id'),
            materialTitle: readerText(materialRow, 'material_title'),
            segmentId: readerText(materialRow, 'segment_id'),
            contentVersion: readerInteger(materialRow, 'content_version'),
            sentenceNumber: readerInteger(materialRow, 'order_index') + 1,
            totalSentences: readerInteger(materialRow, 'total_sentences'),
          };
        }

        const recentAttempts = await readRecentAttempts(5);
        return success({
          targetLanguage,
          dueCardsCount,
          activeVocabularyCount,
          continueReading,
          recentAttempts,
        });
      } catch {
        return dashboardFailure('storage');
      }
    },

    async progress(toLocalDayKey) {
      try {
        const targetLanguage = await readTargetLanguage();
        if (!targetLanguage) return dashboardFailure('notFound');

        const activeVocabularyCount = await readActiveVocabularyCount();
        const { rows: reviewRows } = await database.execute(
          `SELECT rl.reviewed_at FROM effective_review_logs rl
           JOIN review_cards rc ON rc.owner_id = rl.owner_id AND rc.id = rl.card_id
           JOIN vocabulary v ON v.owner_id = rc.owner_id AND v.id = rc.vocabulary_id
           WHERE rl.owner_id = ? AND v.language_profile_id = ?`,
          [ownerId, languageProfileId],
        );
        const { rows: attemptRows } = await database.execute(
          `SELECT a.updated_at FROM practice_attempts a
           JOIN practice_sessions s ON s.owner_id = a.owner_id AND s.id = a.session_id
           WHERE a.owner_id = ? AND s.language_profile_id = ?
             AND a.status = 'submitted' AND a.deleted_at IS NULL`,
          [ownerId, languageProfileId],
        );

        const distinctDays = new Set<string>();
        for (const row of reviewRows) {
          distinctDays.add(toLocalDayKey(readerText(row, 'reviewed_at')));
        }
        for (const row of attemptRows) {
          distinctDays.add(toLocalDayKey(readerText(row, 'updated_at')));
        }

        const recentAttempts = await readRecentAttempts(20);
        return success({
          targetLanguage,
          activeVocabularyCount,
          reviewLogsCount: reviewRows.length,
          submittedAttemptsCount: attemptRows.length,
          activeLocalDaysCount: distinctDays.size,
          recentAttempts,
        });
      } catch {
        return dashboardFailure('storage');
      }
    },
  };
}
