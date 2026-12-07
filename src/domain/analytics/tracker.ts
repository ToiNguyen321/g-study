import type { MaterialScope } from '@/domain/entities/material/material';
import type { StudyActivity, StudySegment } from './analytics';

type Signal = {
  activity: StudyActivity;
  materialId: string | null;
  contentVersion: number | null;
  attemptId: string | null;
  until: number;
  priority: number;
};
type Clock = { monotonic(): number; wall(): Date; id(): string };
type ActiveSegment = StudySegment & {
  tick: number;
  wall: number;
  last: number;
  savedRevision: number;
  zone: number;
};

/** One foreground tracker arbitrates reading, confirmed playback and exercise signals.
 * Interaction refreshes idle time in memory. Only checkpoints and state transitions write.
 * Cumulative revisions support retry, and a bounded queue retains failed writes without blocking study.
 */
export function createStudyTracker(
  save: (segment: StudySegment) => Promise<void>,
  clock: Clock,
) {
  let scope: MaterialScope | null = null;
  let foreground = true;
  let blocked = false;
  let current: ActiveSegment | null = null;
  const signals = new Map<string, Signal>();
  const queue: StudySegment[] = [];
  let pending: Promise<void> | null = null;
  let storageError = false;
  function drain(): Promise<void> {
    if (pending) return pending;
    pending = (async () => {
      while (queue.length) {
        try {
          await save(queue[0]);
          queue.shift();
          storageError = false;
        } catch {
          storageError = true;
          break;
        }
      }
    })().finally(() => {
      pending = null;
    });
    return pending;
  }
  function persist() {
    if (
      !current ||
      current.activeDurationMs <= 0 ||
      current.savedRevision === current.revision
    )
      return true;
    const {
      id,
      ownerId,
      languageProfileId,
      activity,
      materialId,
      contentVersion,
      attemptId,
      startedAt,
      endedAt,
      activeDurationMs,
      revision,
    } = current;
    const segment: StudySegment = {
      id,
      ownerId,
      languageProfileId,
      activity,
      materialId,
      contentVersion,
      ...(attemptId ? { attemptId } : {}),
      startedAt,
      endedAt,
      activeDurationMs,
      revision,
    };
    const index = queue.findIndex((value, i) => i > 0 && value.id === id);
    if (index > 0) queue[index] = segment;
    else if (queue.length < 16) queue.push(segment);
    else {
      storageError = true;
      signals.clear();
      return false;
    }
    current.savedRevision = revision;
    if (!storageError) void drain();
    return true;
  }
  function checkpoint(write = true) {
    const tick = clock.monotonic();
    const date = clock.wall();
    const wall = date.getTime();
    let close = false;
    if (current) {
      const delta = Math.max(0, Math.min(tick, current.last) - current.tick);
      const discontinuity =
        Math.abs(wall - current.wall - (tick - current.tick)) > 2000 ||
        date.getTimezoneOffset() !== current.zone;
      if (!discontinuity && delta > 0) {
        current = {
          ...current,
          endedAt: new Date(current.wall + delta).toISOString(),
          activeDurationMs: current.activeDurationMs + Math.floor(delta),
          revision: current.revision + 1,
          tick,
          wall,
        };
      }
      close = discontinuity || tick >= current.last;
    }
    for (const [key, signal] of signals)
      if (signal.until <= tick) signals.delete(key);
    const selected =
      foreground && !blocked && scope
        ? [...signals.values()].sort((a, b) => b.priority - a.priority)[0]
        : undefined;
    if (
      current &&
      (close ||
        !selected ||
        current.activity !== selected.activity ||
        current.materialId !== selected.materialId ||
        current.contentVersion !== selected.contentVersion ||
        (current.attemptId ?? null) !== selected.attemptId)
    ) {
      if (!persist()) {
        current.last = tick;
        return;
      }
      current = null;
    }
    if (!selected) return;
    if (!current) {
      current = {
        ...scope!,
        id: clock.id(),
        activity: selected.activity,
        materialId: selected.materialId,
        contentVersion: selected.contentVersion,
        ...(selected.attemptId ? { attemptId: selected.attemptId } : {}),
        startedAt: date.toISOString(),
        endedAt: date.toISOString(),
        activeDurationMs: 0,
        revision: 0,
        tick,
        wall,
        last: selected.until,
        savedRevision: 0,
        zone: date.getTimezoneOffset(),
      };
    } else current.last = selected.until;
    if (write && !persist()) {
      current.last = tick;
      signals.clear();
    }
  }
  return {
    setScope(next: MaterialScope | null) {
      checkpoint();
      signals.clear();
      current = null;
      scope = next;
    },
    foreground(active: boolean) {
      checkpoint();
      foreground = active;
      if (!active) {
        signals.clear();
        current = null;
      }
    },
    block(active: boolean) {
      checkpoint();
      blocked = active;
      if (active) {
        signals.clear();
        current = null;
      }
    },
    touch(
      source: string,
      activity: StudyActivity,
      materialId: string | null = null,
      sustained = false,
      contentVersion: number | null = null,
      attemptId: string | null = null,
    ) {
      checkpoint(false);
      if (!foreground || blocked || !scope || storageError) return;
      signals.set(source, {
        activity,
        materialId,
        contentVersion,
        attemptId,
        until: sustained ? Infinity : clock.monotonic() + 120000,
        priority: activity === 'reading' ? 1 : activity === 'listening' ? 2 : 3,
      });
      checkpoint(false);
    },
    stop(source: string) {
      checkpoint(false);
      signals.delete(source);
      checkpoint();
    },
    checkpoint: () => checkpoint(),
    async flush() {
      checkpoint();
      await drain();
      checkpoint();
      await drain();
      if (storageError) throw new Error('Study time could not be saved.');
    },
    async suspend() {
      checkpoint();
      signals.clear();
      current = null;
      scope = null;
      await drain();
      if (storageError) await drain();
      if (storageError) throw new Error('Study time could not be saved.');
    },
    hasStorageError: () => storageError,
  };
}
