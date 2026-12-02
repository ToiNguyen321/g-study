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
  preparing: boolean;
};

/** Plays current-version sentences in order, stopping on errors or interruption. */
export async function playMaterial({
  audio,
  player,
  sources,
  session,
  signal,
  generateMissing,
  speed,
  onProgress,
  wait,
}: {
  audio: AudioSource;
  player: SampleAudioPlayer;
  sources: SampleAudioSource[];
  session: string;
  signal: AbortSignal;
  generateMissing: boolean;
  speed: number;
  onProgress(progress: MaterialAudioProgress): void;
  wait(): Promise<void>;
}): Promise<AudioResult<{ played: number; skipped: number }>> {
  let skipped = 0;
  let played = 0;
  try {
    for (const [index, source] of sources.entries()) {
      if (signal.aborted) return audioFailure('cancelled');
      onProgress({ index, total: sources.length, preparing: true });
      const cached = await audio.read(source);
      if (signal.aborted) return audioFailure('cancelled');
      if (cached.kind === 'left') return cached;
      let asset = cached.value;
      if (!asset && generateMissing) {
        const generated = await audio.generate(source, signal, true);
        if (signal.aborted) return audioFailure('cancelled');
        if (generated.kind === 'left') return generated;
        asset = generated.value;
      }
      if (!asset) {
        skipped++;
        continue;
      }
      const loaded = await player.load(session, asset.fileId);
      if (signal.aborted) return audioFailure('cancelled');
      if (loaded.kind === 'left') return loaded;
      if (speed !== 1) {
        const adjusted = await player.command(session, 'speed', speed);
        if (signal.aborted) return audioFailure('cancelled');
        if (adjusted.kind === 'left') return adjusted;
      }
      const started = await player.command(session, 'play');
      if (signal.aborted) return audioFailure('cancelled');
      if (started.kind === 'left') return started;
      onProgress({ index, total: sources.length, preparing: false });
      let current = started.value;
      while (current.playing && !signal.aborted) {
        await wait();
        if (signal.aborted) return audioFailure('cancelled');
        const snapshot = await player.command(session, 'snapshot');
        if (snapshot.kind === 'left') return snapshot;
        current = snapshot.value;
      }
      if (signal.aborted) return audioFailure('cancelled');
      if (current.positionMs < current.durationMs)
        return audioFailure('cancelled');
      played++;
    }
    return { kind: 'right', value: { played, skipped } };
  } catch {
    return audioFailure('unavailable');
  } finally {
    await player.stop(session).catch(() => {});
  }
}
