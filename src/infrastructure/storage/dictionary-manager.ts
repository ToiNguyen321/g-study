import type { OfflineDictionary } from '@/domain/services/offline-dictionary';
import { unavailableOfflineDictionary } from '@/domain/services/offline-dictionary';
import type {
  DictionaryDescriptor,
  DictionaryInstallerPort,
  DictionaryInstallPhase,
  DictionaryPackInfo,
} from '@/domain/use-cases/dictionary/install';
import {
  createDictionaryInstaller,
  isSupportedDictionaryDescriptor,
} from '@/domain/use-cases/dictionary/install';
import { openDictionary } from './open-dictionary';

export interface DictionaryRegistry {
  read(): Promise<{
    id: string;
    version: string;
    path: string;
    sha256: string;
  } | null>;
  /** Reject traversal, symlinks and paths outside the managed pack directory. */
  isManagedPath(path: string): Promise<boolean>;
  clear(): Promise<void>;
  removeFile(path: string): Promise<void>;
}

export type BundledDictionarySource = {
  descriptor: DictionaryPackInfo;
  /** Resolve a trusted bundled file (or Android derived cache) only on first use. */
  path(): Promise<string>;
};

/** Lazily opens Full if valid, otherwise Basic; one handle is retained at most. */
export function createDictionaryManager(
  descriptors: readonly DictionaryDescriptor[],
  registry: DictionaryRegistry,
  installerPort: DictionaryInstallerPort,
  basic?: BundledDictionarySource,
) {
  const supported = descriptors.filter(isSupportedDictionaryDescriptor);
  // Keep pinned older versions in the trust list; expose only the first (current) version per pack.
  const current = supported.filter(
    (descriptor, index) =>
      supported.findIndex(other => other.id === descriptor.id) === index,
  );
  let handle: { lookup: OfflineDictionary; close(): void } | undefined;
  let activeId: string | undefined;
  let pending: Promise<OfflineDictionary> | undefined;
  let generation = 0;
  let installing = false;
  let replacing = false;
  let skipFull = false;
  let recovery: Promise<OfflineDictionary> | undefined;
  let activeQueries = 0;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const closeIdleHandle = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = undefined;
    if (!activeQueries && !installing && handle) {
      generation++;
      handle.close();
      handle = undefined;
      activeId = undefined;
    }
  };
  const scheduleIdleClose = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(closeIdleHandle, 30_000);
  };
  const idleWaiters: (() => void)[] = [];
  const waitForQueries = () =>
    activeQueries === 0
      ? Promise.resolve()
      : new Promise<void>(resolve => idleWaiters.push(resolve));
  const finishQuery = () => {
    activeQueries--;
    if (activeQueries === 0) {
      idleWaiters.splice(0).forEach(resolve => resolve());
      scheduleIdleClose();
    }
  };
  /** Keep the current dictionary usable during network/hash work. Only SQLite
   * verification and promotion need exclusive access to preserve one open handle.
   */
  const beginReplacement = async () => {
    replacing = true;
    generation++;
    if (pending) await pending;
    await waitForQueries();
    handle?.close();
    handle = undefined;
    activeId = undefined;
  };
  const installer = createDictionaryInstaller(
    {
      ...installerPort,
      async verify(path, descriptor) {
        await beginReplacement();
        return installerPort.verify(path, descriptor);
      },
    },
    current,
  );
  const recoverBasic = (): Promise<OfflineDictionary> => {
    if (recovery) return recovery;
    recovery = (async () => {
      skipFull = true;
      generation++;
      await waitForQueries();
      handle?.close();
      handle = undefined;
      activeId = undefined;
      return manager.lookup();
    })().finally(() => {
      recovery = undefined;
    });
    return recovery;
  };
  const manager = {
    basic: basic?.descriptor ?? null,
    descriptors: current,
    activePack: (): 'basic' | 'full' | null =>
      activeId ? (activeId === basic?.descriptor.id ? 'basic' : 'full') : null,
    installed: () => registry.read().catch(() => null),
    async lookup(): Promise<OfflineDictionary> {
      if (replacing) return unavailableOfflineDictionary;
      if (handle) return handle.lookup;
      if (pending) return pending;
      const request = generation;
      const open = async () => {
        try {
          let descriptor: DictionaryPackInfo | undefined;
          let path: string | undefined;
          let opened: Awaited<ReturnType<typeof openDictionary>> | undefined;
          // A bad Full pack must not block a bundled lookup or destroy its registry.
          if (!skipFull) {
            try {
              const installed = await registry.read();
              const full = installed
                ? supported.find(
                    value =>
                      value.id === installed.id &&
                      value.version === installed.version &&
                      value.sha256 === installed.sha256,
                  )
                : undefined;
              if (
                installed &&
                full &&
                (await registry.isManagedPath(installed.path)) &&
                (await installerPort.size(installed.path)) ===
                  full.installedBytes &&
                (await installerPort.hash(installed.path)) === full.sha256
              ) {
                path = installed.path;
                descriptor = full;
                opened = await openDictionary(
                  path,
                  `${full.source} · ${full.sourceVersion} · ${full.version} · ${full.license} · ${full.attribution}`,
                  full.entryCount,
                );
              }
            } catch {
              opened = undefined;
              descriptor = undefined;
            }
          }
          if (!opened && basic) {
            const info = basic.descriptor;
            path = await basic.path();
            if (
              (await installerPort.size(path)) !== info.installedBytes ||
              (await installerPort.hash(path)) !== info.sha256
            )
              return unavailableOfflineDictionary;
            descriptor = info;
            opened = await openDictionary(
              path,
              `${info.source} · ${info.sourceVersion} · ${info.version} · ${info.license} · ${info.attribution}`,
              info.entryCount,
            );
          }
          if (!opened || !descriptor) return unavailableOfflineDictionary;
          const selected = opened;
          const isFull = descriptor.id !== basic?.descriptor.id;
          if (request !== generation) {
            opened.close();
            return unavailableOfflineDictionary;
          }
          const wrapped: OfflineDictionary = {
            async lookup(term, signal) {
              if (signal?.aborted || replacing || request !== generation)
                return { kind: 'unavailable' };
              activeQueries++;
              let result: Awaited<ReturnType<OfflineDictionary['lookup']>>;
              try {
                result = await selected.lookup.lookup(term, signal);
              } catch {
                result = { kind: 'error' };
              } finally {
                finishQuery();
              }
              if (request !== generation || signal?.aborted)
                return { kind: 'unavailable' };
              if (result.kind === 'error' && isFull && basic)
                return (await recoverBasic()).lookup(term, signal);
              return result;
            },
            async batchLookup(terms, signal) {
              if (signal?.aborted || replacing || request !== generation)
                return terms.map(() => ({ kind: 'unavailable' as const }));
              activeQueries++;
              let results: Awaited<
                ReturnType<OfflineDictionary['batchLookup']>
              >;
              try {
                results = await selected.lookup.batchLookup(terms, signal);
              } catch {
                results = terms.map(() => ({ kind: 'error' as const }));
              } finally {
                finishQuery();
              }
              if (request !== generation || signal?.aborted)
                return terms.map(() => ({ kind: 'unavailable' as const }));
              if (
                isFull &&
                basic &&
                results.some(result => result.kind === 'error')
              )
                return (await recoverBasic()).batchLookup(terms, signal);
              return results;
            },
          };
          handle = { lookup: wrapped, close: selected.close };
          activeId = descriptor.id;
          scheduleIdleClose();
          return handle.lookup;
        } catch {
          return unavailableOfflineDictionary;
        }
      };
      pending = open().finally(() => {
        pending = undefined;
      });
      return pending;
    },
    async isReady() {
      return (await this.lookup()) !== unavailableOfflineDictionary;
    },
    async install(
      id: string,
      progress: (bytes: number) => void,
      signal: AbortSignal,
      onPhase?: (phase: DictionaryInstallPhase) => void,
    ) {
      if (installing) return { kind: 'unavailable' as const };
      installing = true;
      if (idleTimer) clearTimeout(idleTimer);
      try {
        const result = await installer.install(id, progress, signal, onPhase);
        skipFull = false;
        return result;
      } finally {
        replacing = false;
        installing = false;
        if (handle) scheduleIdleClose();
      }
    },
    async remove(id: string) {
      if (installing)
        throw new Error('Dictionary installation is in progress.');
      installing = true;
      if (idleTimer) clearTimeout(idleTimer);
      try {
        if (pending) await pending;
        const installed = await registry.read();
        if (!installed || installed.id !== id) return;
        const managed = await registry
          .isManagedPath(installed.path)
          .catch(() => false);
        await beginReplacement();
        await registry.clear();
        skipFull = false;
        if (managed) await registry.removeFile(installed.path);
      } finally {
        replacing = false;
        installing = false;
        if (handle) scheduleIdleClose();
      }
    },
  };
  return manager;
}
