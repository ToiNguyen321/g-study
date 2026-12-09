import { isRemoteNetworkFailure } from './errors';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { RemoteItem, UpdateManifest } from './contract';
import type { DownloadPlan } from './planner';
import { contentKey } from './catalog';

export type BatchState =
  | 'running'
  | 'paused'
  | 'partial'
  | 'ready'
  | 'canceled';
export type DownloadJob = {
  phase: 'downloading' | 'verifying' | 'installing';
  id: string;
  plan: DownloadPlan;
  manifest: UpdateManifest;
  state: BatchState;
  outcomes: Record<string, 'ready' | 'error'>;
  bytes: number;
  error: string | null;
};
export type BatchSnapshot = { job: DownloadJob | null; hydrated: boolean };
export type BatchRepository = {
  read(): Promise<DownloadJob | null>;
  save(job: DownloadJob): Promise<void>;
};
export type BatchInstaller = {
  registry(): Promise<RemoteItem[]>;
  ready(item: RemoteItem): Promise<boolean>;
  download(
    manifest: UpdateManifest,
    item: RemoteItem,
    scope: MaterialScope,
    progress: (bytes: number) => void,
    phase?: (value: DownloadJob['phase']) => void,
  ): Promise<void>;
  cancel(item: RemoteItem): void;
  pack?: (
    manifest: UpdateManifest,
    transfer: Extract<DownloadPlan['transfers'][number], { kind: 'pack' }>,
    scope: MaterialScope,
    progress: (bytes: number) => void,
    phase?: (value: DownloadJob['phase']) => void,
  ) => Promise<void>;
};

/** One active batch. Only explicit start/resume initiates network; commit boundaries, not byte ticks, are persisted. */
export function createLearningBatch(
  store: BatchRepository,
  installer: BatchInstaller,
  freeBytes: () => Promise<number>,
  makeId: () => string,
) {
  let snapshot: BatchSnapshot = { job: null, hydrated: false };
  const listeners = new Set<() => void>();
  let flight: Promise<void> | null = null,
    generation = 0,
    pause = false;
  let starting = false;
  let hydration: Promise<void> | undefined;
  const publish = (job: DownloadJob | null) => {
    snapshot = { job, hydrated: true };
    listeners.forEach(fn => fn());
  };
  const copy = (job: DownloadJob): DownloadJob => ({
    ...job,
    outcomes: { ...job.outcomes },
  });
  const hydrate = () =>
    (hydration ??= store.read().then(job => {
      publish(job?.state === 'running' ? { ...job, state: 'paused' } : job);
    }));
  async function stop(state: 'paused' | 'canceled') {
    generation++;
    pause = true;
    const job = snapshot.job;
    if (!job || job.state === 'ready') return;
    job.plan.items.forEach(item => installer.cancel(item));
    const stopped = { ...job, state };
    publish(stopped);
    await store.save(stopped);
  }
  async function run() {
    const original = snapshot.job;
    if (!original || flight) return flight ?? Promise.resolve();
    const token = generation;
    pause = false;
    const job = copy(original);
    job.state = 'running';
    job.error = null;
    job.bytes = 0;
    publish(copy(job));
    flight = (async () => {
      await store.save(job);
      for (const item of job.plan.items) {
        if (await installer.ready(item))
          job.outcomes[contentKey(item)] = 'ready';
        else delete job.outcomes[contentKey(item)];
      }
      for (const transfer of job.plan.transfers) {
        if (token !== generation || pause) break;
        const candidates =
          transfer.kind === 'item' ? [transfer.item] : transfer.missing;
        if (candidates.every(i => job.outcomes[contentKey(i)] === 'ready'))
          continue;
        const before = job.bytes;
        const phase = (value: DownloadJob['phase']) => {
          if (token === generation && job.phase !== value) {
            job.phase = value;
            publish(copy(job));
          }
        };
        phase('downloading');
        const progress = (bytes: number) => {
          if (token === generation) {
            job.bytes = Math.min(job.plan.networkBytes, before + bytes);
            publish(copy(job));
          }
        };
        try {
          if ((await freeBytes()) < job.plan.stagingBytes)
            throw new Error('noSpace');
          if (transfer.kind === 'item')
            await installer.download(
              job.manifest,
              transfer.item,
              job.plan.scope,
              progress,
              phase,
            );
          else {
            if (!installer.pack) throw new Error('incompatible');
            await installer.pack(
              job.manifest,
              transfer,
              job.plan.scope,
              progress,
              phase,
            );
          }
          if (token !== generation) return;
          candidates.forEach(i => {
            job.outcomes[contentKey(i)] = 'ready';
          });
        } catch (error) {
          if (token !== generation) return;
          for (const item of candidates)
            job.outcomes[contentKey(item)] = (await installer.ready(item))
              ? 'ready'
              : 'error';
          job.error =
            error instanceof Error && error.message === 'noSpace'
              ? 'noSpace'
              : isRemoteNetworkFailure(error)
              ? 'network'
              : transfer.kind === 'pack'
              ? 'packFailed'
              : 'unavailable';
        }
        await store.save(job);
        if (token === generation) publish(copy(job));
        // A failed pack never silently dispatches a larger item plan.
        if ((transfer.kind === 'pack' && job.error) || job.error === 'network')
          break;
      }
      if (token !== generation) return;
      const complete = job.plan.items.every(
        i => job.outcomes[contentKey(i)] === 'ready',
      );
      job.state = complete ? 'ready' : pause ? 'paused' : 'partial';
      await store.save(job);
      if (token === generation) publish(copy(job));
    })()
      .catch(() => {
        if (token === generation)
          publish({ ...job, state: 'partial', error: 'storage' });
      })
      .finally(() => {
        flight = null;
      });
    return flight;
  }
  return {
    canUnpack: !!installer.pack,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hydrate,
    async start(plan: DownloadPlan, manifest: UpdateManifest) {
      if (starting) throw new Error('busy');
      starting = true;
      try {
        await hydrate();
        if (
          flight ||
          snapshot.job?.state === 'paused' ||
          snapshot.job?.state === 'running' ||
          snapshot.job?.state === 'partial'
        )
          throw new Error('busy');
        if (!plan.items.length) return;
        if (
          plan.revision !== manifest.revision ||
          plan.catalogHash !== manifest.learningContent.sha256
        )
          throw new Error('stalePlan');
        if ((await freeBytes()) < plan.stagingBytes) throw new Error('noSpace');
        generation++;
        publish({
          id: makeId(),
          plan: JSON.parse(JSON.stringify(plan)),
          manifest: JSON.parse(JSON.stringify(manifest)),
          state: 'running',
          phase: 'downloading',
          outcomes: {},
          bytes: 0,
          error: null,
        });
        return run();
      } finally {
        starting = false;
      }
    },
    async pause() {
      pause = true;
      if (flight) await flight;
    },
    async resume(scope: MaterialScope) {
      await hydrate();
      const job = snapshot.job;
      if (!job || job.state === 'ready' || job.state === 'canceled') return;
      if (
        job.plan.scope.ownerId !== scope.ownerId ||
        job.plan.scope.languageProfileId !== scope.languageProfileId
      )
        throw new Error('scopeChanged');
      if (flight) await flight;
      return run();
    },
    cancel: () => stop('canceled'),
    interrupt: () => stop('paused'),
  };
}
