import type { ReviewRating } from '@/domain/entities/review/review';

const minuteMs = 60_000;
const dayMs = 86_400_000;
const maxIntervalDays = 365;
const targetRetention = 0.9;
const negLnTarget = -Math.log(targetRetention); // ~0.1053605

export type ScheduledReview = {
  intervalDays: number;
  repetitions: number;
  lapses: number;
  reviewedAt: string;
  previousDueAt: string;
  nextDueAt: string;
};

export type EbbinghausCardInput = {
  dueAt?: string;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  lastReviewedAt?: string | null;
};

/**
 * Computes Memory Stability S (in days) under Hermann Ebbinghaus's
 * Forgetting Curve R(t) = exp(-t / S) calibrated so R(intervalDays) = 90%.
 */
export function ebbinghausStabilityDays(card: EbbinghausCardInput): number {
  if (card.repetitions <= 0 && !card.lastReviewedAt) {
    return 0;
  }
  if (card.intervalDays <= 0) {
    // Re-learning step after lapse: steep short-term decay (~6 hours).
    return 0.25;
  }
  const lapsePenalty = 1 / (1 + Math.max(0, card.lapses) * 0.08);
  return Number(
    Math.max(0.5, (card.intervalDays / negLnTarget) * lapsePenalty).toFixed(2),
  );
}

/**
 * Computes current Retrievability R(t) in [0, 1] using Ebbinghaus's
 * exponential forgetting curve R(t) = exp(-t / S).
 */
export function ebbinghausRetention(
  card: EbbinghausCardInput,
  now: Date,
): number {
  if (card.repetitions <= 0 && !card.lastReviewedAt) {
    return 1;
  }
  const referenceIso = card.lastReviewedAt ?? card.dueAt;
  if (!referenceIso) {
    return 1;
  }
  const referenceMs = Date.parse(referenceIso);
  if (Number.isNaN(referenceMs)) {
    return 1;
  }
  const elapsedDays = Math.max(0, (now.getTime() - referenceMs) / dayMs);
  const stability = ebbinghausStabilityDays(card);
  if (stability <= 0) {
    return 1;
  }
  const retention = Math.exp(-elapsedDays / stability);
  return Math.max(0, Math.min(1, retention));
}

/**
 * Generates sample points along the Ebbinghaus forgetting curve R(t) = exp(-t / S)
 * across a 30-day window for chart visualization.
 */
export function ebbinghausCurvePoints(
  stabilityDays: number,
  days: readonly number[] = [0, 1, 3, 7, 14, 21, 30],
): { day: number; retentionPercent: number }[] {
  const effectiveStability = stabilityDays > 0 ? stabilityDays : 1.5;
  return days.map(day => ({
    day,
    retentionPercent: Math.round(
      Math.max(0, Math.min(1, Math.exp(-day / effectiveStability))) * 100,
    ),
  }));
}

/** Builds a controlled Active Recall hint without exposing the full answer. */
export function cardActiveRecallHint(card: {
  surfaceForm: string;
  meaning: string;
  example: string;
}): string {
  const example = card.example.trim();
  const term = card.surfaceForm.trim();
  if (example.length > 0 && term.length > 0) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
    const maskedExample = example.replace(regex, '_____');
    if (maskedExample !== example) {
      return maskedExample;
    }
  }
  const words = card.meaning.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  return words
    .map(word => {
      const chars = Array.from(word);
      if (chars.length <= 1) return chars[0] ?? '';
      return `${chars[0]}${'•'.repeat(Math.min(4, chars.length - 1))}`;
    })
    .join(' ');
}

/**
 * Computes the next SRS interval and UTC due timestamp deterministically,
 * accounting for Ebbinghaus elapsed forgetting recovery (desirable difficulty).
 */
export function scheduleReview(
  card: {
    dueAt: string;
    intervalDays: number;
    repetitions: number;
    lapses: number;
    lastReviewedAt?: string | null;
  },
  rating: ReviewRating,
  now: Date,
): ScheduledReview {
  const reviewedAt = now.toISOString();
  const oldDays = Math.max(0, card.intervalDays);
  const repetitions = card.repetitions + 1;

  if (rating === 'again') {
    return {
      intervalDays: 0,
      repetitions,
      lapses: card.lapses + 1,
      reviewedAt,
      previousDueAt: card.dueAt,
      nextDueAt: new Date(now.getTime() + 10 * minuteMs).toISOString(),
    };
  }

  let effectiveDays = oldDays;
  if (oldDays > 0 && card.lastReviewedAt) {
    const lastMs = Date.parse(card.lastReviewedAt);
    if (!Number.isNaN(lastMs)) {
      const elapsedDays = Math.max(0, (now.getTime() - lastMs) / dayMs);
      if (elapsedDays > oldDays && (rating === 'good' || rating === 'easy')) {
        // Desirable difficulty bonus: recalling successfully after the due date strengthens memory stability.
        const overdueBonus = Math.min(oldDays, elapsedDays - oldDays) * 0.5;
        effectiveDays = oldDays + Math.round(overdueBonus);
      }
    }
  }

  const multiplier = rating === 'hard' ? 1.2 : rating === 'good' ? 2 : 3;
  const minimumDays = rating === 'easy' ? 3 : 1;
  const intervalDays = Math.min(
    maxIntervalDays,
    Math.max(minimumDays, Math.ceil(effectiveDays * multiplier)),
  );

  return {
    intervalDays,
    repetitions,
    lapses: card.lapses,
    reviewedAt,
    previousDueAt: card.dueAt,
    nextDueAt: new Date(now.getTime() + intervalDays * dayMs).toISOString(),
  };
}

/** Previews the next Ebbinghaus Forgetting Curve spacing interval for UI buttons. */
export function previewInterval(
  card: {
    dueAt: string;
    intervalDays: number;
    repetitions: number;
    lapses: number;
    lastReviewedAt?: string | null;
  },
  rating: ReviewRating,
  now: Date,
) {
  const scheduled = scheduleReview(card, rating, now);
  return formatReviewInterval(scheduled.nextDueAt, now);
}

/** Formats the elapsed time until a scheduler's proposed due date for the rating buttons. */
export function formatReviewInterval(
  dueAt: string,
  now: Date,
): { unit: 'minutes' | 'days'; count: number } {
  const elapsed = Date.parse(dueAt) - now.getTime();
  return elapsed < dayMs
    ? { unit: 'minutes', count: Math.max(1, Math.ceil(elapsed / minuteMs)) }
    : { unit: 'days', count: Math.ceil(elapsed / dayMs) };
}
