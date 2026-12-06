import { audioFailure } from '@/domain/entities/audio/sample-audio';
import type {
  AudioFailure,
  AudioResult,
  SampleAudioAsset,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import type {
  MaterialQueueItemInput,
  MaterialQueuePlayer,
  MaterialQueueSnapshot,
} from '@/domain/services/audio-ports';
import type { MaterialAudioProgress } from '@/domain/use-cases/audio/play-material';

type QueueAudioSource = {
  clips?(
    source: SampleAudioSource,
    asset: SampleAudioAsset,
  ): Promise<
    | readonly {
        source: SampleAudioSource;
        startMs: number;
        endMs: number;
        label: string;
      }[]
    | null
  >;
  read(
    source: SampleAudioSource,
  ): Promise<AudioResult<SampleAudioAsset | null>>;
  generate(
    source: SampleAudioSource,
    signal: AbortSignal,
    consent: boolean,
  ): Promise<AudioResult<SampleAudioAsset>>;
};

export type PlannedQueueItem = {
  planIndex: number;
  source: SampleAudioSource;
  asset: SampleAudioAsset;
  label: string;
  startMs?: number;
  endMs?: number;
};

export type MaterialQueueSessionHandle = {
  notifyForeground: () => void;
  notifyBackground: () => void;
  abortGeneration: () => void;
  syncCommand: (snapshot: MaterialQueueSnapshot) => void;
};

/**
 * Formats a privacy-safe positional label (e.g. "1/35" or "1-3/35") for system media surfaces.
 * Never includes private lesson titles or sentence text.
 */
export function formatQueueItemLabel(
  prefix: string,
  headNumber: number,
  tailNumber: number,
  totalSegments: number,
): string {
  const range =
    tailNumber > headNumber ? `${headNumber}–${tailNumber}` : `${headNumber}`;
  return `${prefix} ${range}/${totalSegments}`;
}

/**
 * Resolves the contiguous cached prefix around `startPlanIndex` and runs it via the native queue.
 * Foreground-only generation appends newly synthesized items without polling in background.
 */
export async function playMaterialQueue({
  audio,
  queue,
  sources,
  labels,
  session,
  signal,
  generationSignal,
  startPlanIndex,
  startSegmentId,
  generateMissing,
  speed,
  loop,
  getLoop,
  stopAtGap,
  requireFirstSource,
  isBackground,
  onPrefixChange,
  onProgress,
  onSnapshot,
  onReadyHandle,
  onGenerationBlocked,
  wait,
}: {
  audio: QueueAudioSource;
  queue: MaterialQueuePlayer;
  sources: SampleAudioSource[];
  labels: string[];
  session: string;
  signal: AbortSignal;
  generationSignal: AbortSignal;
  startPlanIndex: number;
  startSegmentId?: string;
  generateMissing: boolean;
  speed: number;
  loop: boolean;
  getLoop?: () => boolean;
  stopAtGap: boolean;
  requireFirstSource: boolean;
  isBackground: () => boolean;
  onPrefixChange?: (
    durationsMs: number[],
    items: PlannedQueueItem[],
    completeArticle: boolean,
  ) => void | Promise<void>;
  onProgress: (progress: MaterialAudioProgress) => void;
  onSnapshot?: (snapshot: MaterialQueueSnapshot) => void;
  onReadyHandle?: (handle: MaterialQueueSessionHandle) => void;
  onGenerationBlocked?: (index: number, error: AudioFailure) => void;
  wait: () => Promise<void>;
}): Promise<AudioResult<{ played: number; skipped: number }>> {
  if (
    sources.length === 0 ||
    startPlanIndex < 0 ||
    startPlanIndex >= sources.length
  ) {
    return { kind: 'right', value: { played: 0, skipped: 0 } };
  }

  const readCached = async (
    index: number,
  ): Promise<AudioResult<SampleAudioAsset | null>> => {
    const cached = await audio.read(sources[index]);
    return cached;
  };

  let head = startPlanIndex;
  let tail = startPlanIndex - 1;
  const cachedMap = new Map<number, SampleAudioAsset>();

  const firstCheck = await readCached(startPlanIndex);
  if (signal.aborted) return audioFailure('cancelled');
  if (firstCheck.kind === 'left') return firstCheck;

  let hasGapBefore = startPlanIndex > 0;
  let skippedBefore = 0;

  if (firstCheck.value) {
    cachedMap.set(startPlanIndex, firstCheck.value);
    tail = startPlanIndex;
    // Extend backwards so global timeline seek covers contiguous cached items from the start.
    for (let idx = startPlanIndex - 1; idx >= 0; idx--) {
      const prev = await readCached(idx);
      if (signal.aborted) return audioFailure('cancelled');
      if (prev.kind === 'left') return prev;
      if (!prev.value) break;
      cachedMap.set(idx, prev.value);
      head = idx;
    }
    hasGapBefore = head > 0;
    for (let idx = startPlanIndex + 1; idx < sources.length; idx++) {
      const next = await readCached(idx);
      if (signal.aborted) return audioFailure('cancelled');
      if (next.kind === 'left') return next;
      if (!next.value) break;
      cachedMap.set(idx, next.value);
      tail = idx;
    }
  } else if (!generateMissing) {
    if (stopAtGap || requireFirstSource) return audioFailure('missing');
    // Uncached head in cached-only mode: locate the first contiguous cached run.
    let found = -1;
    for (let idx = startPlanIndex + 1; idx < sources.length; idx++) {
      const check = await readCached(idx);
      if (signal.aborted) return audioFailure('cancelled');
      if (check.kind === 'left') return check;
      if (check.value) {
        found = idx;
        cachedMap.set(idx, check.value);
        break;
      }
      skippedBefore++;
    }
    if (found < 0) {
      return { kind: 'right', value: { played: 0, skipped: sources.length } };
    }
    head = found;
    tail = found;
    hasGapBefore = true;
    for (let idx = found + 1; idx < sources.length; idx++) {
      const next = await readCached(idx);
      if (signal.aborted) return audioFailure('cancelled');
      if (next.kind === 'left') return next;
      if (!next.value) break;
      cachedMap.set(idx, next.value);
      tail = idx;
    }
  } else {
    if (isBackground() || generationSignal.aborted) {
      return audioFailure('missing');
    }
    onProgress({
      index: startPlanIndex,
      total: sources.length,
      source: sources[startPlanIndex],
      preparing: true,
    });
    const generated = await audio.generate(
      sources[startPlanIndex],
      generationSignal,
      true,
    );
    if (signal.aborted) return audioFailure('cancelled');
    if (generated.kind === 'left') return generated;
    cachedMap.set(startPlanIndex, generated.value);
    head = startPlanIndex;
    tail = startPlanIndex;
    // Keep contiguous items before startPlanIndex if already cached.
    for (let idx = startPlanIndex - 1; idx >= 0; idx--) {
      const prev = await readCached(idx);
      if (signal.aborted) return audioFailure('cancelled');
      if (prev.kind === 'left') return prev;
      if (!prev.value) break;
      cachedMap.set(idx, prev.value);
      head = idx;
    }
    hasGapBefore = head > 0;
  }

  const activeItems: PlannedQueueItem[] = [];
  const expand = async (
    planIndex: number,
    source: SampleAudioSource,
    asset: SampleAudioAsset,
  ): Promise<PlannedQueueItem[]> => {
    const clips = await audio.clips?.(source, asset);
    if (!clips?.length)
      return [{ planIndex, source, asset, label: labels[planIndex] ?? '' }];
    // A partition must cover all original audio, once, without cropping silence or changing speed.
    let end = 0;
    for (const clip of clips) {
      if (
        !Number.isSafeInteger(clip.startMs) ||
        !Number.isSafeInteger(clip.endMs) ||
        clip.startMs !== end ||
        clip.endMs <= clip.startMs ||
        clip.endMs > asset.durationMs
      )
        return [{ planIndex, source, asset, label: labels[planIndex] ?? '' }];
      end = clip.endMs;
    }
    if (end !== asset.durationMs)
      return [{ planIndex, source, asset, label: labels[planIndex] ?? '' }];
    return clips.map(clip => ({
      planIndex,
      source: clip.source,
      asset: { ...asset, durationMs: clip.endMs - clip.startMs },
      label: clip.label,
      startMs: clip.startMs,
      endMs: clip.endMs,
    }));
  };
  for (let idx = head; idx <= tail; idx++) {
    const asset = cachedMap.get(idx);
    if (!asset) break;
    activeItems.push(...(await expand(idx, sources[idx], asset)));
    if (signal.aborted) return audioFailure('cancelled');
  }

  const requestedSentence = startSegmentId
    ? activeItems.findIndex(item => item.source.segmentId === startSegmentId)
    : -1;
  if (startSegmentId && requestedSentence < 0) return audioFailure('missing');
  const queueStartIndex =
    requestedSentence >= 0
      ? requestedSentence
      : Math.max(
          0,
          activeItems.findIndex(item => item.planIndex === startPlanIndex),
        );
  let nextPlanIndex = tail + 1;
  let completeArticle = !hasGapBefore && nextPlanIndex >= sources.length;
  await onPrefixChange?.(
    activeItems.map(item => item.asset.durationMs),
    activeItems,
    completeArticle,
  );

  const toNativeItem = (item: PlannedQueueItem): MaterialQueueItemInput => ({
    fileId: item.asset.fileId,
    durationMs: item.asset.durationMs,
    label: item.label,
    ...(item.startMs !== undefined && {
      startMs: item.startMs,
      endMs: item.endMs,
    }),
  });

  if (signal.aborted) return audioFailure('cancelled');
  const started = await queue.start(session, {
    items: activeItems.map(toNativeItem),
    completeArticle,
    speed,
    repeatAll: loop && completeArticle,
    startIndex: queueStartIndex,
    paused: false,
  });
  if (signal.aborted) {
    await queue.stop(session);
    return audioFailure('cancelled');
  }
  if (started.kind === 'left') return started;

  let latestSnapshot = started.value;
  let wakeWaiter: (() => void) | null = null;
  let wakeForegroundWait: (() => void) | null = null;
  let generationBlockedError: AudioFailure | undefined;
  let generationAborted = false;

  const wake = () => {
    const resolve = wakeWaiter;
    wakeWaiter = null;
    resolve?.();
    const resolveFg = wakeForegroundWait;
    wakeForegroundWait = null;
    resolveFg?.();
  };

  signal.addEventListener('abort', wake, { once: true });
  onReadyHandle?.({
    notifyForeground: wake,
    notifyBackground: () => {
      const resolveFg = wakeForegroundWait;
      wakeForegroundWait = null;
      resolveFg?.();
    },
    abortGeneration: () => {
      generationAborted = true;
    },
    syncCommand: snap => {
      if (snap.sequence >= latestSnapshot.sequence) {
        latestSnapshot = snap;
        const item = activeItems[snap.itemIndex] ?? activeItems[0];
        if (item) {
          onProgress({
            index: item.planIndex,
            total: sources.length,
            source: item.source,
            preparing: false,
            positionMs: snap.itemPositionMs,
            durationMs: item.asset.durationMs,
          });
        }
        onSnapshot?.(snap);
      }
    },
  });

  const emitSnapshot = (snap: MaterialQueueSnapshot) => {
    if (snap.sequence >= latestSnapshot.sequence) {
      latestSnapshot = snap;
    }
    const item = activeItems[latestSnapshot.itemIndex] ?? activeItems[0];
    if (item) {
      onProgress({
        index: item.planIndex,
        total: sources.length,
        source: item.source,
        preparing: false,
        positionMs: latestSnapshot.itemPositionMs,
        durationMs: item.asset.durationMs,
      });
    }
    onSnapshot?.(latestSnapshot);
  };

  emitSnapshot(started.value);

  // Foreground-only background generation appends newly synthesized items without stalling playback.
  const generatorPromise = (async () => {
    if (!generateMissing) return;
    while (
      nextPlanIndex < sources.length &&
      !signal.aborted &&
      !generationSignal.aborted &&
      !generationAborted &&
      !isBackground()
    ) {
      const idx = nextPlanIndex;
      const source = sources[idx];
      const existing = await audio.read(source);
      if (signal.aborted || generationSignal.aborted || generationAborted)
        break;
      if (existing.kind === 'left') {
        generationBlockedError = existing.error;
        onGenerationBlocked?.(idx, existing.error);
        break;
      }
      let asset = existing.value;
      if (!asset) {
        if (isBackground()) break;
        const generated = await audio.generate(source, generationSignal, true);
        if (signal.aborted || generationSignal.aborted || generationAborted) {
          break;
        }
        if (generated.kind === 'left') {
          generationBlockedError = generated.error;
          onGenerationBlocked?.(idx, generated.error);
          break;
        }
        asset = generated.value;
      }
      const newItems = await expand(idx, source, asset);
      if (signal.aborted || generationSignal.aborted || isBackground()) break;
      const appended = await queue.append(session, newItems.map(toNativeItem));
      if (appended.kind === 'left' || signal.aborted) break;
      activeItems.push(...newItems);
      nextPlanIndex = idx + 1;
      completeArticle = !hasGapBefore && nextPlanIndex >= sources.length;
      await onPrefixChange?.(
        activeItems.map(entry => entry.asset.durationMs),
        activeItems,
        completeArticle,
      );
      if (completeArticle && (getLoop?.() ?? loop)) {
        const repeated = await queue.control(session, 'repeat', 1);
        if (repeated.kind === 'right') {
          emitSnapshot(repeated.value);
          continue;
        }
      }
      emitSnapshot(appended.value);
    }
  })();

  try {
    while (!signal.aborted) {
      if (
        latestSnapshot.state === 'completed' ||
        latestSnapshot.state === 'stopped' ||
        latestSnapshot.state === 'failed'
      ) {
        break;
      }
      if (isBackground()) {
        // Sleep without 300 ms JS timers while AVQueuePlayer runs natively in background.
        await new Promise<void>(resolve => {
          wakeWaiter = resolve;
          if (signal.aborted || !isBackground()) wake();
        });
      } else {
        await Promise.race([
          wait(),
          new Promise<void>(resolve => {
            wakeForegroundWait = resolve;
          }),
        ]);
        wakeForegroundWait = null;
      }
      if (signal.aborted) break;
      if (isBackground()) continue;
      const polled = await queue.control(session, 'snapshot');
      if (signal.aborted) break;
      if (polled.kind === 'left') {
        await queue.stop(session);
        return polled;
      }
      emitSnapshot(polled.value);
    }

    await generatorPromise.catch(() => {});
    await queue.stop(session);

    if (signal.aborted) return audioFailure('cancelled');
    if (latestSnapshot.state === 'failed') {
      return audioFailure(latestSnapshot.errorCode ?? 'unavailable');
    }
    if (latestSnapshot.state === 'stopped') {
      return {
        kind: 'right',
        value: { played: activeItems.length, skipped: skippedBefore },
      };
    }

    const reachedGap = nextPlanIndex < sources.length;
    if (reachedGap && (stopAtGap || generateMissing)) {
      if (generationBlockedError) {
        return {
          kind: 'left',
          error: generationBlockedError,
        };
      }
      return audioFailure('missing');
    }

    return {
      kind: 'right',
      value: {
        played: activeItems.length,
        skipped: skippedBefore + Math.max(0, sources.length - nextPlanIndex),
      },
    };
  } finally {
    signal.removeEventListener('abort', wake);
  }
}
