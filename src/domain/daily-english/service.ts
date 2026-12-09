import type { MaterialScope } from '@/domain/entities/material/material';
import type { LearningLevel } from '@/domain/learning/content';
import type { DailyDescriptor } from '@/domain/remote-updates/contract';
import { assetsRoot } from '@/domain/remote-updates/contract';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
import { localDate, parseDailyPack } from './content';
import type { DailyPack, DailyPreferences, DailySnapshot } from './content';

export interface DailyRepository {
  preferences(scope: MaterialScope): Promise<DailyPreferences>;
  setPreferences(
    scope: MaterialScope,
    patch: Partial<DailyPreferences>,
  ): Promise<void>;
  cached(): Promise<{ pack: DailyPack; hash: string } | null>;
  install(
    raw: string,
    descriptor: DailyDescriptor,
    scope: MaterialScope,
    valid: () => boolean,
  ): Promise<void>;
  today(
    scope: MaterialScope,
    date: string,
    level: LearningLevel | null,
    pack: DailyPack,
    valid: () => boolean,
  ): Promise<DailySnapshot | null>;
}
/** A small content job reuses T30 transport; no timer, analytics, study mutation, or background service. */
export function createDailyEnglish(
  repository: DailyRepository,
  bundled: DailyPack,
  fetchText: RemoteTransport,
  now: () => Date,
) {
  let status: { updating: boolean; error: boolean } = {
    updating: false,
    error: false,
  };
  const listeners = new Set<() => void>();
  let retryAt = 0,
    failures = 0;
  let generation = 0,
    suspended = 0,
    controller: AbortController | undefined,
    flight: Promise<void> | undefined;
  const changed = () => listeners.forEach(fn => fn());
  const invalidate = () => {
    generation++;
    controller?.abort();
  };
  return {
    getSnapshot: () => status,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    invalidate,
    suspend() {
      suspended++;
      invalidate();
      let done = false;
      return () => {
        if (!done) {
          done = true;
          suspended--;
          changed();
        }
      };
    },
    async read(scope: MaterialScope, level: LearningLevel | null) {
      const token = generation;
      const preferences = await repository.preferences(scope),
        cached = await repository.cached();
      const valid = () => token === generation && !suspended;
      if (!valid()) throw new Error('canceled');
      const pack =
        cached && cached.pack.version >= bundled.version
          ? cached.pack
          : bundled;
      // Legacy display preferences are retained for backups, but daily content is now always visible.
      const snapshot = await repository.today(
        scope,
        localDate(now()),
        level,
        pack,
        valid,
      );
      return {
        preferences,
        snapshot,
        version: pack.version,
      };
    },
    async setPreferences(
      scope: MaterialScope,
      patch: Partial<DailyPreferences>,
    ) {
      await repository.setPreferences(scope, patch);
      changed();
    },
    /** Automatic refresh and the manual retry join one flight. Only the Daily English descriptor is downloaded. */
    refresh(
      scope: MaterialScope,
      descriptor: DailyDescriptor | undefined,
      manual = false,
    ): Promise<void> {
      if (suspended || !descriptor || descriptor.version < bundled.version)
        return Promise.resolve();
      if (flight) return flight;
      if (!manual && now().getTime() < retryAt) return Promise.resolve();
      const token = generation,
        abort = new AbortController();
      controller = abort;
      const valid = () =>
        !suspended && token === generation && !abort.signal.aborted;
      status = { updating: true, error: false };
      changed();
      flight = (async () => {
        if (!valid()) return;
        const cache = await repository.cached();
        if (!valid()) return;
        if (cache) {
          if (cache.pack.version > descriptor.version) return;
          if (cache.pack.version === descriptor.version) {
            if (cache.hash !== descriptor.sha256)
              throw new Error('dailyVersionConflict');
            return;
          }
        }
        const raw = await fetchText(
          assetsRoot + descriptor.path,
          descriptor.byteLength,
          abort.signal,
        );
        parseDailyPack(raw, descriptor);
        if (!valid()) return;
        await repository.install(raw, descriptor, scope, valid);
        if (valid()) {
          retryAt = 0;
          failures = 0;
          changed();
        }
      })()
        .catch(error => {
          if (valid()) {
            retryAt =
              now().getTime() +
              Math.min(15 * 60000, 60000 * 2 ** Math.min(failures++, 4));
            status = { ...status, error: true };
            changed();
          }
          throw error;
        })
        .finally(() => {
          flight = undefined;
          status = { ...status, updating: false };
          changed();
        });
      return flight;
    },
  };
}
