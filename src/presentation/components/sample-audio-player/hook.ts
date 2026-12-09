import { useIsFocused } from '@react-navigation/native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { composeSampleAudio } from '@/di/sample-audio';
import type { OfflineConfig } from '@/domain/entities/audio/offline-tts';
import type {
  AudioFailure,
  PlayerCommand,
  PlayerSnapshot,
  SampleAudioAsset,
  SampleAudioProvider,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';

let nextSession = 0;

type SeekRequest = { value: number; relative: boolean };

/** Owns a cancellable foreground sentence session and stops native playback on cleanup.
 * `autoGenerate` is opt-in for an explicit Reader speaker tap: synthesize a cache miss
 * with the installed configuration, then play. Defaults preserve manual generation elsewhere.
 */
export function useSampleAudioPlayer(
  { materialId, segmentId, contentVersion, text }: SampleAudioSource,
  cacheOnly = false,
  provider?: SampleAudioProvider,
  autoPlay = false,
  autoGenerate = false,
) {
  const { profile, languageProfile } = useLocalWorkspace();
  const ownerId = profile.id;
  const { id: languageProfileId } = languageProfile;
  const source = useMemo(
    () => ({ materialId, segmentId, contentVersion, text }),
    [materialId, segmentId, contentVersion, text],
  );
  const { player, readSelected, generateSelected, offlineSettings } = useMemo(
    () => composeSampleAudio({ ownerId, languageProfileId }),
    [ownerId, languageProfileId],
  );

  const focused = useIsFocused();
  const [foreground, setForeground] = useState(
    AppState.currentState !== 'background' &&
      AppState.currentState !== 'inactive',
  );
  const [asset, setAsset] = useState<SampleAudioAsset | null | undefined>();
  const [offlineConfig, setOfflineConfig] = useState<OfflineConfig | null>(
    null,
  );
  const [state, setState] = useState<PlayerSnapshot | null>(null);
  const [error, setError] = useState<AudioFailure | null>(null);
  const [generating, setGenerating] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const session = useRef<{
    id: string;
    controller: AbortController;
    pending: boolean;
    polling: boolean;
    action: number;
    snapshot: PlayerSnapshot | null;
    seeks: SeekRequest[] | null;
  } | null>(null);

  useEffect(() => {
    const listener = AppState.addEventListener('change', value => {
      if (value !== 'active') session.current?.controller.abort();
      setForeground(value === 'active');
    });
    return () => listener.remove();
  }, []);

  useEffect(() => {
    if (!focused || !foreground) return;
    const current = {
      id: `reader-audio-${++nextSession}`,
      controller: new AbortController(),
      pending: false,
      polling: false,
      action: 0,
      snapshot: null as PlayerSnapshot | null,
      seeks: null as SeekRequest[] | null,
    };
    session.current = current;
    setAsset(undefined);
    setState(null);
    setGenerating(false);
    setError(null);
    const { signal } = current.controller;
    async function read() {
      const settings = await offlineSettings(source);
      if (signal.aborted) return;
      if (settings.kind === 'left') {
        setError(settings.error);
        return;
      }
      const resolvedConfig = settings.value;
      const result = await readSelected(source, resolvedConfig, cacheOnly);
      if (signal.aborted) return;
      if (
        provider === 'kitten' &&
        !resolvedConfig &&
        (result.kind === 'left' || !result.value)
      ) {
        setOfflineConfig(null);
        setError({ code: 'offlineModelMissing' });
        return;
      }
      setOfflineConfig(resolvedConfig);
      if (result.kind === 'left') {
        setError(result.error);
        return;
      }
      let selected = result.value;
      // Only the explicit Reader speaker action opts into synthesis; other players keep manual generation.
      if (
        autoPlay &&
        autoGenerate &&
        !selected &&
        !cacheOnly &&
        resolvedConfig
      ) {
        current.pending = true;
        setGenerating(true);
        try {
          const generated = await generateSelected(
            source,
            resolvedConfig,
            signal,
          );
          if (signal.aborted) return;
          if (generated.kind === 'left') {
            setError(generated.error);
            return;
          }
          selected = generated.value;
        } finally {
          current.pending = false;
          if (!signal.aborted) setGenerating(false);
        }
      }
      setAsset(selected);
      if (autoPlay && selected !== null) {
        current.pending = true;
        current.action++;
        try {
          const loaded = await player.load(current.id, selected.fileId);
          if (signal.aborted) return;
          if (loaded.kind === 'left') {
            if (loaded.error.code === 'missing') setAsset(null);
            if (loaded.error.code !== 'cancelled') setError(loaded.error);
            return;
          }
          current.snapshot = loaded.value;
          setState(loaded.value);
          const started = await player.command(current.id, 'play');
          if (signal.aborted) return;
          if (started.kind === 'left') {
            current.snapshot = null;
            setState(null);
            if (started.error.code !== 'cancelled') setError(started.error);
          } else {
            current.snapshot = started.value;
            setState(started.value);
          }
        } finally {
          current.pending = false;
        }
      }
    }
    read();
    return () => {
      session.current = null;
      current.controller.abort();
      player.stop(current.id).catch(() => {
        // The platform also releases playback when the host pauses or is invalidated.
      });
    };
  }, [
    readSelected,
    generateSelected,
    source,
    focused,
    foreground,
    attempt,
    player,
    cacheOnly,
    offlineSettings,
    provider,
    autoPlay,
    autoGenerate,
  ]);

  const playing = state?.playing === true;
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(async () => {
      const current = session.current;
      if (
        !current ||
        current.pending ||
        current.polling ||
        current.controller.signal.aborted
      )
        return;
      current.polling = true;
      const action = current.action;
      try {
        const result = await player.command(current.id, 'snapshot');
        if (current.controller.signal.aborted || current.action !== action)
          return;
        if (result.kind === 'left') {
          current.snapshot = null;
          setState(null);
          if (result.error.code !== 'cancelled') setError(result.error);
        } else {
          current.snapshot = result.value;
          setState(result.value);
        }
      } finally {
        current.polling = false;
      }
    }, 350);
    return () => clearInterval(timer);
  }, [player, playing]);

  async function generate() {
    if (cacheOnly) return;
    if (provider === 'kitten' && !offlineConfig) {
      setError({ code: 'offlineModelMissing' });
      return;
    }
    const current = session.current;
    if (!current || current.pending || current.controller.signal.aborted)
      return;
    current.pending = true;
    setGenerating(true);
    setError(null);
    const { signal } = current.controller;
    try {
      const result = await generateSelected(source, offlineConfig, signal);
      if (signal.aborted) return;
      if (result.kind === 'left') setError(result.error);
      else setAsset(result.value);
    } finally {
      current.pending = false;
      if (!signal.aborted) setGenerating(false);
    }
  }

  async function control(
    command: PlayerCommand,
    value?: number,
    relative = false,
  ) {
    const current = session.current;
    if (!current || !asset || current.controller.signal.aborted) return;
    if (current.pending) {
      if (command === 'seek' && value !== undefined)
        current.seeks?.push({ value, relative });
      return;
    }
    current.pending = true;
    const seeks: SeekRequest[] = [];
    current.seeks = seeks;
    current.action++;
    setError(null);
    const {
      id,
      controller: { signal },
    } = current;
    try {
      let snapshot = current.snapshot;
      if (snapshot === null) {
        const loaded = await player.load(id, asset.fileId);
        if (signal.aborted) return;
        if (loaded.kind === 'left') {
          if (loaded.error.code === 'missing') setAsset(null);
          if (loaded.error.code !== 'cancelled') setError(loaded.error);
          return;
        }
        snapshot = loaded.value;
        current.snapshot = snapshot;
        setState(snapshot);
      }
      // Apply each relative action to the position acknowledged by the previous command.
      let next: { command: PlayerCommand; value?: number; relative: boolean } =
        { command, value, relative };
      while (!signal.aborted) {
        const target =
          next.command === 'seek' && next.value !== undefined
            ? Math.min(
                snapshot.durationMs,
                Math.max(
                  0,
                  (next.relative ? snapshot.positionMs : 0) + next.value,
                ),
              )
            : next.value;
        const result = await player.command(id, next.command, target);
        if (signal.aborted) return;
        if (result.kind === 'left') {
          current.snapshot = null;
          setState(null);
          if (result.error.code !== 'cancelled') setError(result.error);
          return;
        }
        snapshot = result.value;
        current.snapshot = snapshot;
        setState(snapshot);
        const seek = seeks.shift();
        if (!seek) break;
        next = { command: 'seek', ...seek };
      }
    } finally {
      current.seeks = null;
      current.pending = false;
    }
  }

  return {
    asset,
    offlineConfig,
    state,
    error,
    generating,
    control,
    seekBy: (offsetMs: number) => control('seek', offsetMs, true),
    generate,
    reload: () => setAttempt(value => value + 1),
  };
}
