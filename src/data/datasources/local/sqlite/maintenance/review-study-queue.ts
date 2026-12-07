import type { SqliteExecutor } from '../database';

/** Deletes disposable queue rows only after a run ends. Attempts, retry links
 * and older backup cursors must remain resolvable, including undone events.
 */
export async function pruneEndedStudyQueue(
  db: SqliteExecutor,
  session?: { ownerId: string; id: string },
) {
  await db.execute(
    `DELETE FROM review_study_items AS item
     WHERE ${session ? 'item.owner_id = ? AND item.session_id = ? AND' : ''}
     EXISTS (
       SELECT 1 FROM review_study_sessions run
       WHERE run.owner_id = item.owner_id AND run.id = item.session_id
         AND run.status = 'ended' AND run.current_item_id IS NOT item.id
     )
     AND NOT EXISTS (
       SELECT 1 FROM review_study_events event
       WHERE event.owner_id = item.owner_id AND event.session_id = item.session_id
         AND event.item_id = item.id
     )
     AND NOT EXISTS (
       SELECT 1 FROM review_study_events event
       WHERE event.owner_id = item.owner_id AND event.session_id = item.session_id
         AND event.retry_item_id = item.id
     )`,
    session ? [session.ownerId, session.id] : [],
  );
}
