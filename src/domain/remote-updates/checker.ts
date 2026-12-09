import { isRemoteNetworkFailure } from './errors';
import {
  assetsRoot,
  canonicalJson,
  parseManifest,
  parseRemoteCatalog,
  updateLimits,
} from './contract';
import type { RemoteCatalog, UpdateManifest } from './contract';
import { diffCatalog } from './notices';

export type UpdateCache = {
  manifestRaw: string;
  catalogRaw: string;
  lastSuccess: string;
};
export type UpdateSnapshot = {
  online: boolean | null;
  cache: UpdateCache | null;
  manifest: UpdateManifest | null;
  appPolicy: UpdateManifest | null;
  catalog: RemoteCatalog | null;
  refreshing: boolean;
  error: 'incompatible' | 'unavailable' | 'network' | null;
};
export type UpdateRepository = {
  readAppPolicy(): Promise<string | null>;
  commitAppPolicy(raw: string, valid: () => boolean): Promise<void>;
  read(): Promise<{ cache: UpdateCache | null }>;
  commit(
    cache: UpdateCache,
    previousRevision: number | null,
    valid: () => boolean,
  ): Promise<void>;
};
export type RemoteTransport = (
  url: string,
  cap: number,
  signal: AbortSignal,
  progress?: (bytes: number) => void,
) => Promise<string>;

/** One device-local checker, mounted after local hydration. Network never holds a database transaction. */
export function createUpdateChecker(
  repository: UpdateRepository,
  fetchText: RemoteTransport,
  now: () => Date = () => new Date(),
) {
  let snapshot: UpdateSnapshot = {
    online: null,
    cache: null,
    manifest: null,
    appPolicy: null,
    catalog: null,
    refreshing: false,
    error: null,
  };
  const listeners = new Set<() => void>();
  let hydrated: Promise<void> | undefined, flight: Promise<void> | undefined;
  let startup: Promise<void> | undefined;
  let suspended = 0;
  let generation = 0,
    controller: AbortController | undefined,
    failures = 0,
    retryAt = 0;
  const publish = (patch: Partial<UpdateSnapshot>) => {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach(fn => fn());
  };
  const hydrate = () =>
    (hydrated ??= Promise.all([repository.read(), repository.readAppPolicy()])
      .then(([saved, policyRaw]) => {
        // Enforcement is independent of reconstructible learning indexes and has no expiry.
        const appPolicy = policyRaw === null ? null : parseManifest(policyRaw);
        publish({ appPolicy });
        if (!saved.cache) {
          return;
        }
        try {
          const manifest = parseManifest(saved.cache.manifestRaw);
          const catalog = parseRemoteCatalog(saved.cache.catalogRaw, manifest);
          if (!Number.isFinite(Date.parse(saved.cache.lastSuccess)))
            throw new Error('invalidDate');
          publish({
            ...saved,
            manifest,
            catalog,
            appPolicy: appPolicy ?? manifest,
          });
        } catch {
          publish({ error: 'unavailable' });
        }
      })
      .catch(error => {
        hydrated = undefined;
        throw error;
      }));
  const checker = {
    /** One automatic metadata check per process. Bypass the cache TTL on cold start; all consumers join this promise. */
    checkAtStartup(): Promise<void> {
      if (snapshot.online === false) return Promise.resolve();
      return (startup ??= checker.refresh(true));
    },
    setConnectivity(online: boolean) {
      publish({ online });
    },
    suspend() {
      suspended++;
      generation++;
      controller?.abort();
      let released = false;
      return () => {
        if (!released) {
          released = true;
          suspended--;
        }
      };
    },
    notify() {
      publish({});
    },
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hydrate,
    /** Restore/profile/background fences invalidate late replies before commit, including inside the transaction. */
    invalidate() {
      generation++;
      controller?.abort();
    },
    refresh(manual = false): Promise<void> {
      if (suspended) return Promise.resolve();
      if (flight) return flight;
      const token = generation;
      const abort = new AbortController();
      controller = abort;
      const valid = () => token === generation && !abort.signal.aborted;
      flight = (async () => {
        await hydrate();
        if (!valid()) return;
        const age = snapshot.cache
          ? now().getTime() - Date.parse(snapshot.cache.lastSuccess)
          : Infinity;
        if (
          !manual &&
          (snapshot.online === false ||
            (age >= 0 && age < 60 * 60 * 1000) ||
            now().getTime() < retryAt)
        )
          return;
        publish({ refreshing: true, error: null });
        const previous = snapshot.manifest;
        try {
          const manifestRaw = await fetchText(
            assetsRoot + 'updates/manifest.json',
            updateLimits.manifest,
            abort.signal,
          );
          const manifest = parseManifest(manifestRaw);
          if (!valid()) return;
          if (
            previous &&
            (manifest.revision < previous.revision ||
              (manifest.revision === previous.revision &&
                canonicalJson(manifestRaw) !==
                  canonicalJson(snapshot.cache!.manifestRaw)))
          )
            throw new Error('revisionConflict');
          // Persist before presenting the gate. Catalog failure or process death must not undo it.
          await repository.commitAppPolicy(manifestRaw, valid);
          if (!valid()) return;
          publish({ appPolicy: manifest });
          const catalogRaw =
            previous?.learningContent.sha256 ===
              manifest.learningContent.sha256 && snapshot.cache
              ? snapshot.cache.catalogRaw
              : await fetchText(
                  assetsRoot + manifest.learningContent.path,
                  manifest.learningContent.byteLength,
                  abort.signal,
                );
          const catalog = parseRemoteCatalog(catalogRaw, manifest);
          diffCatalog(snapshot.catalog, catalog);
          if (!valid()) return;
          const cache = {
            manifestRaw,
            catalogRaw,
            lastSuccess: now().toISOString(),
          };
          await repository.commit(cache, previous?.revision ?? null, valid);
          if (!valid()) return;
          failures = 0;
          retryAt = 0;
          publish({ cache, manifest, catalog });
        } catch (error) {
          if (!valid()) return;
          retryAt =
            now().getTime() +
            Math.min(15 * 60 * 1000, 60000 * 2 ** Math.min(failures++, 4));
          publish({
            error:
              error instanceof Error && error.message === 'incompatible'
                ? 'incompatible'
                : isRemoteNetworkFailure(error)
                ? 'network'
                : 'unavailable',
          });
        } finally {
          if (token === generation) publish({ refreshing: false });
        }
      })()
        .catch(() => {
          if (valid()) publish({ error: 'unavailable', refreshing: false });
        })
        .finally(() => {
          flight = undefined;
          if (controller === abort) controller = undefined;
          if (snapshot.refreshing) publish({ refreshing: false });
        });
      return flight;
    },
  };
  return checker;
}
