import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { localApp } from '@/di/local-app';
import type {
  OfflineClip,
  OfflineConfig,
} from '@/domain/entities/audio/offline-tts';
import { audioFailure } from '@/domain/entities/audio/sample-audio';
import type {
  AudioFailure,
  AudioResult,
  SampleAudioAsset,
} from '@/domain/entities/audio/sample-audio';

import { useOfflineTts } from './use-offline-tts';

let sequence = 0;
type Playback = {
  key: string;
  session: string;
  controller: AbortController;
  status: 'preparing' | 'playing';
};

export function useOfflineClip() {
  const tts = useOfflineTts();
  const focused = useIsFocused();
  const active = useRef<Playback | null>(null);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [error, setError] = useState<AudioFailure | null>(null);

  const stop = useCallback((update = true) => {
    const current = active.current;
    active.current = null;
    current?.controller.abort();
    if (current)
      localApp.offlinePlayer.stop(current.session).catch(() => {
        // Native audio is also released when app focus is lost.
      });
    if (update) setPlayback(null);
  }, []);

  useEffect(() => {
    if (!focused) stop();
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') stop();
    });
    return () => {
      listener.remove();
      stop(false);
    };
  }, [focused, stop]);

  useEffect(() => {
    if (playback?.status !== 'playing') return;
    let pending = false;
    const timer = setInterval(async () => {
      if (pending) return;
      pending = true;
      try {
        const state = await localApp.offlinePlayer.command(
          playback.session,
          'snapshot',
        );
        if (
          active.current?.session === playback.session &&
          (state.kind === 'left' || !state.value.playing)
        )
          stop();
      } finally {
        pending = false;
      }
    }, 350);
    return () => clearInterval(timer);
  }, [playback, stop]);

  /** Shares cancellable, foreground-only playback with locally cached Gemini previews. */
  async function playAsset(
    key: string,
    loadAsset: (signal: AbortSignal) => Promise<AudioResult<SampleAudioAsset>>,
  ) {
    if (
      !focused ||
      AppState.currentState === 'background' ||
      AppState.currentState === 'inactive'
    )
      return;
    const same = active.current?.key === key;
    stop();
    if (same) return;

    const controller = new AbortController();
    const current: Playback = {
      key,
      session: `offline-clip-${++sequence}`,
      controller,
      status: 'preparing',
    };
    active.current = current;
    setPlayback(current);
    setError(null);
    const { signal } = controller;
    const result = await loadAsset(signal).catch(() =>
      audioFailure('unavailable'),
    );
    if (signal.aborted) return;
    if (result.kind === 'left') {
      setError(result.error);
      stop();
      return;
    }
    const loaded = await localApp.offlinePlayer.load(
      current.session,
      result.value.fileId,
    );
    if (signal.aborted) return;
    const started =
      loaded.kind === 'left'
        ? loaded
        : await localApp.offlinePlayer.command(current.session, 'play');
    if (signal.aborted) return;
    if (started.kind === 'left') {
      setError(started.error);
      stop();
      return;
    }
    setPlayback({ ...current, status: 'playing' });
  }

  function play(clip: OfflineClip, config?: OfflineConfig) {
    return playAsset(`${clip.kind}:${clip.ref}`, async signal => {
      const selected = config
        ? ({ kind: 'right', value: config } as const)
        : await tts.settingsFor();
      if (signal.aborted) return audioFailure('cancelled');
      if (selected.kind === 'left') return selected;
      if (!selected.value) return audioFailure('offlineModelMissing');
      return tts.generateClip(selected.value, clip, signal);
    });
  }

  return { play, playAsset, playback, error, stop };
}
