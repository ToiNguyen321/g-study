import type { SqliteExecutor } from '@/data/datasources/local/sqlite/database';
import type { MaterialScope } from '@/domain/entities/material/material';
import { localDayStart } from '@/domain/analytics/analytics';

/** Today's counts reuse the scheduled-card budget definition and never infer ratings from UI state. */
export async function readTodayActivity(
  tx: SqliteExecutor,
  scope: MaterialScope,
  end: Date,
) {
  const args = [scope.ownerId, scope.languageProfileId];
  const todayStart = localDayStart(end).toISOString();
  const {
    rows: [todayCounts],
  } = await tx.execute(
    `SELECT (SELECT count(*) FROM vocabulary WHERE owner_id=? AND language_profile_id=? AND created_at>=? AND created_at<=?) AS words,(SELECT count(DISTINCT l.card_id) FROM effective_review_logs l JOIN review_cards c ON c.owner_id=l.owner_id AND c.id=l.card_id JOIN vocabulary v ON v.owner_id=c.owner_id AND v.id=c.vocabulary_id WHERE l.owner_id=? AND v.language_profile_id=? AND l.reviewed_at>=? AND l.reviewed_at<=?) AS cards,(SELECT count(*) FROM practice_attempts a JOIN practice_sessions p ON p.owner_id=a.owner_id AND p.id=a.session_id WHERE a.owner_id=? AND p.language_profile_id=? AND a.status='submitted' AND a.deleted_at IS NULL AND a.updated_at>=? AND a.updated_at<=?) AS attempts,(SELECT daily_review_goal FROM language_profiles WHERE owner_id=? AND id=?) AS goal`,
    [
      ...args,
      todayStart,
      end.toISOString(),
      ...args,
      todayStart,
      end.toISOString(),
      ...args,
      todayStart,
      end.toISOString(),
      ...args,
    ],
  );

  return {
    newWords: Number(todayCounts.words),
    reviewedCards: Number(todayCounts.cards),
    submitted: Number(todayCounts.attempts),
    budgetRemaining: Math.max(
      0,
      Number(todayCounts.goal) - Number(todayCounts.cards),
    ),
  };
}
