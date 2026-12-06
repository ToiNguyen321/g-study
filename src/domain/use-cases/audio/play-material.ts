import { audioFailure } from '@/domain/entities/audio/sample-audio';
import type {
  AudioResult,
  SampleAudioAsset,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import type { SampleAudioPlayer } from '@/domain/services/audio-ports';

type AudioSource = {
  read(
    source: SampleAudioSource,
  ): Promise<AudioResult<SampleAudioAsset | null>>;
  generate(
    source: SampleAudioSource,
    signal: AbortSignal,
    consent: boolean,
  ): Promise<AudioResult<SampleAudioAsset>>;
};

export type MaterialAudioProgress = {
  index: number;
  total: number;
  source: SampleAudioSource;
  preparing: boolean;
  positionMs?: number;
  durationMs?: number;
  /** Optional foreground sentence projection inside an unchanged Gemini paragraph WAV. */
  playbackSegmentId?: string;
};

export type MaterialAudioPosition = { index: number; positionMs: number };

const articleRepeatDelayMs = 5_000;

function waitBeforeRepeat(signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    const timer = setTimeout(finish, articleRepeatDelayMs);
    signal.addEventListener('abort', finish, { once: true });

    function finish() {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    }
  });
}

export function locateMaterialAudioPosition(
  durations: readonly number[],
  elapsedMs: number,
): MaterialAudioPosition | null {
  const total = durations.reduce((sum, duration) => sum + duration, 0);
  if (total <= 0 || !Number.isFinite(elapsedMs)) return null;
  let remaining = Math.min(total - 1, Math.max(0, elapsedMs));
  for (const [index, duration] of durations.entries()) {
    if (remaining < duration) return { index, positionMs: remaining };
    remaining -= duration;
  }
  return null;
}

/** Plays current-version sentences in order, stopping on errors or interruption. */
export async function playMaterial({
  audio,
  player,
  sources,
  session,
  signal,
  generateMissing,
  speed,
  loop = false,
  stopAtGap = false,
  requireFirstSource = false,
  isPaused,
  takeSeek,
  onProgress,
  wait,
  isBackground,
}: {
  audio: AudioSource;
  player: SampleAudioPlayer;
  sources: SampleAudioSource[];
  session: string;
  signal: AbortSignal;
  generateMissing: boolean;
  speed: number | (() => number);
  loop?: boolean | (() => boolean);
  stopAtGap?: boolean;
  requireFirstSource?: boolean;
  isPaused?: () => boolean;
  takeSeek?: () => MaterialAudioPosition | null;
  onProgress(progress: MaterialAudioProgress): void;
  wait(): Promise<void>;
  isBackground?: () => boolean;
}): Promise<AudioResult<{ played: number; skipped: number }>> {
  let skipped = 0;
  let totalPlayed = 0;
  let hasStartedPlayback = false;
  let position: MaterialAudioPosition = { index: 0, positionMs: 0 };
  try {
    while (!signal.aborted) {
      let passPlayed = 0;
      skipped = 0;
      position = { index: 0, positionMs: 0 };
      while (position.index < sources.length) {
        const { index, positionMs } = position;
        const source = sources[index];
        position = { index: index + 1, positionMs: 0 };
        if (signal.aborted) return audioFailure('cancelled');
        if (!hasStartedPlayback) {
          onProgress({ index, total: sources.length, source, preparing: true });
        }
        const cached = await audio.read(source);
        if (signal.aborted) return audioFailure('cancelled');
        if (cached.kind === 'left') return cached;
        let asset = cached.value;
        if (!asset && generateMissing) {
          if (isBackground?.()) return audioFailure('missing');
          if (hasStartedPlayback) {
            onProgress({
              index,
              total: sources.length,
              source,
              preparing: true,
            });
          }
          const generated = await audio.generate(source, signal, true);
          if (signal.aborted) return audioFailure('cancelled');
          if (generated.kind === 'left') return generated;
          asset = generated.value;
        }
        if (!asset) {
          if (stopAtGap || (requireFirstSource && index === 0))
            return audioFailure('missing');
          skipped++;
          continue;
        }
        const loaded = await player.load(session, asset.fileId);
        if (signal.aborted) return audioFailure('cancelled');
        if (loaded.kind === 'left') return loaded;
        const rate = typeof speed === 'function' ? speed() : speed;
        if (rate !== 1) {
          const adjusted = await player.command(session, 'speed', rate);
          if (signal.aborted) return audioFailure('cancelled');
          if (adjusted.kind === 'left') return adjusted;
        }
        let current = loaded.value;
        if (positionMs > 0) {
          const moved = await player.command(session, 'seek', positionMs);
          if (signal.aborted) return audioFailure('cancelled');
          if (moved.kind === 'left') return moved;
          current = moved.value;
        }
        if (!isPaused?.()) {
          if (signal.aborted) return audioFailure('cancelled');
          const started = await player.command(session, 'play');
          if (signal.aborted) return audioFailure('cancelled');
          if (started.kind === 'left') return started;
          current = started.value;
        }
        function reportPlayback() {
          hasStartedPlayback = true;
          onProgress({
            index,
            total: sources.length,
            source,
            preparing: false,
            positionMs: current.positionMs,
            durationMs: current.durationMs,
          });
        }
        reportPlayback();
        // A user pause preserves the loaded file and its native position. Other playback
        // interruptions still leave the queue unless the native player reached the end.
        let jump = takeSeek?.();
        while (!jump && (current.playing || isPaused?.()) && !signal.aborted) {
          await wait();
          if (signal.aborted) return audioFailure('cancelled');
          const snapshot = await player.command(session, 'snapshot');
          if (snapshot.kind === 'left') return snapshot;
          current = snapshot.value;
          jump = takeSeek?.();
          if (isPaused) reportPlayback();
        }
        if (signal.aborted) return audioFailure('cancelled');
        if (jump) {
          position = jump;
          continue;
        }
        if (current.positionMs < current.durationMs)
          return audioFailure('cancelled');
        totalPlayed++;
        passPlayed++;
      }
      const shouldLoop = typeof loop === 'function' ? loop() : loop;
      if (!shouldLoop || passPlayed === 0 || signal.aborted) break;
      await waitBeforeRepeat(signal);
      if (signal.aborted) return audioFailure('cancelled');
      if (typeof loop === 'function' && !loop()) break;
    }
    return { kind: 'right', value: { played: totalPlayed, skipped } };
  } catch {
    return audioFailure('unavailable');
  } finally {
    await player.stop(session).catch(() => {});
  }
}
