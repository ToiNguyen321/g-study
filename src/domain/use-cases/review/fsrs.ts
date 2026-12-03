import { createEmptyCard, FSRSVersion, fsrs, Rating, State } from 'ts-fsrs';
import type { Card, Grade } from 'ts-fsrs';

import type {
  ReviewCard,
  ReviewLog,
  ReviewRating,
} from '@/domain/entities/review/review';

const scheduler = fsrs({ request_retention: 0.9, enable_fuzz: false });
const ratingMap: Record<ReviewRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const schedulerVersion = {
  engine: 'fsrs',
  packageVersion: '5.2.3',
  modelVersion: FSRSVersion,
  configVersion: 'retention-0.9-v1',
  stateSchemaVersion: 1,
} as const;

export function encodeFsrsState(card: Card) {
  return JSON.stringify({ ...schedulerVersion, payload: card });
}

export function decodeFsrsState(raw: string): Card | null {
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!decoded || typeof decoded !== 'object') return null;
  const envelope = decoded as Record<string, unknown>;
  if (
    Object.entries(schedulerVersion).some(
      ([key, value]) => envelope[key] !== value,
    )
  )
    return null;
  if (!envelope.payload || typeof envelope.payload !== 'object') return null;
  const payload = envelope.payload as Record<string, unknown>;
  const due = typeof payload.due === 'string' ? new Date(payload.due) : null;
  const last =
    typeof payload.last_review === 'string'
      ? new Date(payload.last_review)
      : undefined;
  if (
    !due ||
    !Number.isFinite(due.getTime()) ||
    (payload.last_review !== undefined &&
      (!last || !Number.isFinite(last.getTime()))) ||
    (payload.state !== State.New &&
      payload.state !== State.Learning &&
      payload.state !== State.Review &&
      payload.state !== State.Relearning)
  )
    return null;
  const fields = [
    'stability',
    'difficulty',
    'elapsed_days',
    'scheduled_days',
    'learning_steps',
    'reps',
    'lapses',
  ] as const;
  if (
    fields.some(
      key =>
        typeof payload[key] !== 'number' ||
        !Number.isFinite(payload[key]) ||
        Number(payload[key]) < 0,
    )
  )
    return null;
  return {
    due,
    last_review: last,
    state: payload.state,
    stability: Number(payload.stability),
    difficulty: Number(payload.difficulty),
    elapsed_days: Number(payload.elapsed_days),
    scheduled_days: Number(payload.scheduled_days),
    learning_steps: Number(payload.learning_steps),
    reps: Number(payload.reps),
    lapses: Number(payload.lapses),
  };
}

/** Replays complete, effective history. Eligibility remains tied to the separately persisted legacy due date. */
export function replayLegacyForFsrs(
  card: Pick<ReviewCard, 'id' | 'dueAt' | 'lastReviewedAt' | 'repetitions'>,
  logs: readonly ReviewLog[],
) {
  if (
    logs.length !== card.repetitions ||
    !Number.isFinite(Date.parse(card.dueAt))
  )
    return null;
  const ordered = [...logs].sort(
    (a, b) =>
      a.reviewedAt.localeCompare(b.reviewedAt) || a.id.localeCompare(b.id),
  );
  if (
    (ordered.at(-1)?.reviewedAt ?? null) !== card.lastReviewedAt ||
    (ordered.length && ordered.at(-1)?.nextDueAt !== card.dueAt) ||
    ordered.some(
      (log, index) =>
        log.cardId !== card.id ||
        !Number.isFinite(Date.parse(log.reviewedAt)) ||
        (index > 0 && log.previousDueAt !== ordered[index - 1].nextDueAt),
    )
  )
    return null;
  let state = createEmptyCard(new Date(ordered[0]?.reviewedAt ?? card.dueAt));
  for (const log of ordered)
    state = scheduler.next(
      state,
      new Date(log.reviewedAt),
      ratingMap[log.rating],
    ).card;
  return state;
}

export function previewFsrs(card: Card, now: Date) {
  return scheduler.repeat(card, now);
}

export function scheduleFsrs(card: Card, rating: ReviewRating, now: Date) {
  return scheduler.next(card, now, ratingMap[rating]).card;
}
