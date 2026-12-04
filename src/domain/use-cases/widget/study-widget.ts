import {
  studyWidgetHorizonHours,
  studyWidgetMaxBytes,
  studyWidgetMaxEntries,
  studyWidgetSchemaVersion,
  studyWidgetSlotMinutes,
} from '@/domain/entities/widget/study-widget';
import type {
  ReadingWidgetSnapshot,
  ReviewWidgetTimelineEntry,
  StudyWidgetSnapshot,
  VocabularyWidgetCandidate,
  VocabularyWidgetTimelineEntry,
} from '@/domain/entities/widget/study-widget';
import { localCalendarDay } from '@/domain/use-cases/dashboard/dashboard';

export type WidgetActiveCardInput = {
  id: string;
  vocabularyId: string;
  senseId: string;
  direction: 'targetToExplanation' | 'explanationToTarget';
  dueAt: string;
  term: string;
  phonetic: string | null;
  partOfSpeech: string | null;
  meaning: string;
  example: string | null;
};

export type WidgetReviewLogInput = {
  cardId: string;
  reviewedAt: string;
};

export type BuildStudyWidgetInput = {
  now: Date;
  generationId: string;
  revision: number;
  privacyEpoch: number;
  profileId: string;
  timeZone: string;
  uiLocale: string;
  lockContentAllowed: boolean;
  dailyReviewGoal: number;
  cards: WidgetActiveCardInput[];
  reviewLogs: WidgetReviewLogInput[];
  reading: ReadingWidgetSnapshot | null;
  toLocalDayKey?: (isoTimestamp: string) => string;
};

/** Truncates text cleanly on Unicode grapheme/codepoint boundaries without cutting surrogate pairs. */
export function truncateGraphemes(text: string, maxUnits: number): string {
  const codepoints = Array.from(text.trim());
  if (codepoints.length <= maxUnits) return codepoints.join('');
  return `${codepoints.slice(0, Math.max(0, maxUnits - 1)).join('')}…`;
}

function nextLocalMidnightAfter(
  fromMs: number,
  toLocalDayKey: (isoTimestamp: string) => string,
): number {
  const baseDay = toLocalDayKey(new Date(fromMs).toISOString());
  // Walk by hour then refine to minute so DST days (23h/25h) are handled accurately.
  let probe = fromMs + 60 * 60 * 1000;
  const maxProbe = fromMs + 28 * 60 * 60 * 1000;
  while (probe <= maxProbe) {
    if (toLocalDayKey(new Date(probe).toISOString()) !== baseDay) {
      let lo = probe - 60 * 60 * 1000;
      let hi = probe;
      while (hi - lo > 60_000) {
        const mid = Math.floor((lo + hi) / 2);
        if (toLocalDayKey(new Date(mid).toISOString()) === baseDay) lo = mid;
        else hi = mid;
      }
      return Math.ceil(hi / 60_000) * 60_000;
    }
    probe += 60 * 60 * 1000;
  }
  return fromMs + 24 * 60 * 60 * 1000;
}

function pickDueVocabularyCandidate(
  cards: WidgetActiveCardInput[],
  effectiveMs: number,
): VocabularyWidgetCandidate | null {
  const due = cards.filter(card => {
    const dueMs = Date.parse(card.dueAt);
    return (
      Number.isFinite(dueMs) &&
      dueMs <= effectiveMs &&
      card.meaning.trim().length > 0
    );
  });
  if (due.length === 0) return null;
  due.sort((a, b) => {
    const cmpDue = Date.parse(a.dueAt) - Date.parse(b.dueAt);
    if (cmpDue !== 0) return cmpDue;
    // Prefer recognition cards when two directions share the same vocabulary/due time.
    if (a.direction !== b.direction) {
      return a.direction === 'targetToExplanation' ? -1 : 1;
    }
    const cmpVocab = a.vocabularyId.localeCompare(b.vocabularyId);
    if (cmpVocab !== 0) return cmpVocab;
    return a.id.localeCompare(b.id);
  });
  const top = due[0];
  return {
    vocabularyId: top.vocabularyId,
    senseId: top.senseId,
    term: truncateGraphemes(top.term, 60),
    phonetic: top.phonetic ? truncateGraphemes(top.phonetic, 48) : null,
    partOfSpeech: top.partOfSpeech
      ? truncateGraphemes(top.partOfSpeech, 24)
      : null,
    meaning: truncateGraphemes(top.meaning, 120),
    example: top.example ? truncateGraphemes(top.example, 120) : null,
  };
}

function byteLengthUtf8(value: string): number {
  let bytes = 0;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/**
 * Computes the deterministic 48-hour Study Widget projection from committed domain inputs.
 * Enforces slot coalescing (5 min), local calendar midnight resets, entry cap, and 512 KiB size cap.
 */
export function buildStudyWidgetSnapshot(
  input: BuildStudyWidgetInput,
): StudyWidgetSnapshot {
  const toLocalDayKey = input.toLocalDayKey ?? localCalendarDay;
  const nowMs = input.now.getTime();
  const horizonEndMs = nowMs + studyWidgetHorizonHours * 60 * 60 * 1000;
  const slotMs = studyWidgetSlotMinutes * 60 * 1000;

  // Deduplicate active cards by card ID.
  const cardById = new Map<string, WidgetActiveCardInput>();
  for (const card of input.cards) {
    if (!cardById.has(card.id)) cardById.set(card.id, card);
  }
  const uniqueCards = Array.from(cardById.values());

  // Group unique reviewed card IDs per local calendar day.
  const reviewedByDay = new Map<string, Set<string>>();
  for (const log of input.reviewLogs) {
    const dayKey = toLocalDayKey(log.reviewedAt);
    let set = reviewedByDay.get(dayKey);
    if (!set) {
      set = new Set();
      reviewedByDay.set(dayKey, set);
    }
    set.add(log.cardId);
  }

  // Collect exact candidate timeline milestones: now, local midnight boundaries, and coalesced due times.
  const timestamps = new Set<number>([nowMs]);
  let midnight = nextLocalMidnightAfter(nowMs, toLocalDayKey);
  while (midnight < horizonEndMs) {
    timestamps.add(midnight);
    midnight = nextLocalMidnightAfter(midnight + 1000, toLocalDayKey);
  }
  for (const card of uniqueCards) {
    const dueMs = Date.parse(card.dueAt);
    if (!Number.isFinite(dueMs) || dueMs <= nowMs || dueMs >= horizonEndMs) {
      continue;
    }
    const coalesced = Math.ceil(dueMs / slotMs) * slotMs;
    if (coalesced < horizonEndMs) {
      timestamps.add(coalesced);
    }
  }

  const sortedTimes = Array.from(timestamps).sort((a, b) => a - b);
  const cappedTimes = sortedTimes.slice(0, studyWidgetMaxEntries);

  const reviewTimeline: ReviewWidgetTimelineEntry[] = [];
  const vocabularyTimeline: VocabularyWidgetTimelineEntry[] = [];
  let previousCandidateKey: string | null | undefined;

  for (const ts of cappedTimes) {
    const iso = new Date(ts).toISOString();
    const dayKey = toLocalDayKey(iso);
    const reviewedTodayCount = reviewedByDay.get(dayKey)?.size ?? 0;

    let dueCount = 0;
    let nextDueAtMs: number | null = null;
    for (const card of uniqueCards) {
      const dueMs = Date.parse(card.dueAt);
      if (!Number.isFinite(dueMs)) continue;
      if (dueMs <= ts) {
        dueCount += 1;
      } else if (nextDueAtMs === null || dueMs < nextDueAtMs) {
        nextDueAtMs = dueMs;
      }
    }

    const availableToStudyCount = Math.min(
      dueCount,
      Math.max(0, input.dailyReviewGoal - reviewedTodayCount),
    );

    reviewTimeline.push({
      effectiveAt: iso,
      dueCount,
      availableToStudyCount,
      reviewedTodayCount,
      dailyReviewGoal: input.dailyReviewGoal,
      hasAnyEligibleCard: uniqueCards.length > 0,
      nextDueAt:
        nextDueAtMs !== null ? new Date(nextDueAtMs).toISOString() : null,
    });

    const candidate = pickDueVocabularyCandidate(uniqueCards, ts);
    const candidateKey = candidate
      ? `${candidate.vocabularyId}:${candidate.senseId}`
      : null;
    if (
      vocabularyTimeline.length === 0 ||
      candidateKey !== previousCandidateKey
    ) {
      previousCandidateKey = candidateKey;
      vocabularyTimeline.push({
        effectiveAt: iso,
        candidate,
      });
    }
  }

  const normalizedReading = input.reading
    ? {
        ...input.reading,
        title: truncateGraphemes(input.reading.title, 80),
        textPreview: input.reading.textPreview
          ? truncateGraphemes(input.reading.textPreview, 120)
          : null,
      }
    : null;

  let snapshot: StudyWidgetSnapshot = {
    schemaVersion: studyWidgetSchemaVersion,
    generationId: input.generationId,
    revision: input.revision,
    privacyEpoch: input.privacyEpoch,
    generatedAt: input.now.toISOString(),
    validUntil: new Date(horizonEndMs).toISOString(),
    profileId: input.profileId,
    timeZone: input.timeZone,
    uiLocale: input.uiLocale,
    lockContentAllowed: input.lockContentAllowed,
    reviewTimeline,
    reading: normalizedReading,
    vocabularyTimeline,
  };

  // Enforce 512 KiB size cap: drop optional preview/example text first, then trim horizon.
  if (byteLengthUtf8(JSON.stringify(snapshot)) > studyWidgetMaxBytes) {
    snapshot = {
      ...snapshot,
      reading: snapshot.reading
        ? { ...snapshot.reading, textPreview: null }
        : null,
      vocabularyTimeline: snapshot.vocabularyTimeline.map(entry => ({
        ...entry,
        candidate: entry.candidate
          ? { ...entry.candidate, example: null }
          : null,
      })),
    };
  }
  while (
    byteLengthUtf8(JSON.stringify(snapshot)) > studyWidgetMaxBytes &&
    snapshot.reviewTimeline.length > 1
  ) {
    const nextReview = snapshot.reviewTimeline.slice(
      0,
      Math.max(1, Math.floor(snapshot.reviewTimeline.length * 0.75)),
    );
    const cutoffIso = nextReview[nextReview.length - 1].effectiveAt;
    const cutoffMs = Date.parse(cutoffIso);
    const nextVocab = snapshot.vocabularyTimeline.filter(
      entry => Date.parse(entry.effectiveAt) <= cutoffMs,
    );
    snapshot = {
      ...snapshot,
      validUntil: new Date(cutoffMs + slotMs).toISOString(),
      reviewTimeline: nextReview,
      vocabularyTimeline:
        nextVocab.length > 0
          ? nextVocab
          : snapshot.vocabularyTimeline.slice(0, 1),
    };
  }

  return snapshot;
}
