import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { composeSampleAudio } from '@/di/sample-audio';
import { localApp } from '@/di/local-app';
import type { OfflineConfig } from '@/domain/entities/audio/offline-tts';
import { sampleAudioDefaultVoice } from '@/domain/entities/audio/sample-audio';
import type {
  AudioFailure,
  AudioResult,
  PlayerCommand,
  PlayerSnapshot,
  SampleAudioAsset,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import type { ReaderDocument } from '@/domain/entities/reader/reader';
import {
  locateMaterialAudioPosition,
  playMaterial,
} from '@/domain/use-cases/audio/play-material';
import { planArticleSpeechFrom } from '@/domain/use-cases/audio/chunk-text';
import { geminiTrialText } from '@/domain/use-cases/audio/gemini-article-trial';
import type {
  MaterialAudioPosition,
  MaterialAudioProgress,
} from '@/domain/use-cases/audio/play-material';
import { useOfflineTts } from '@/presentation/hooks/use-offline-tts';

let sequence = 0;

export type MaterialAudioDocument = Pick<
  ReaderDocument,
  'id' | 'contentVersion' | 'segments'
>;

type QuotaResume = {
  index: number;
  segmentId: string;
  fromSegmentId?: string;
  voice: string;
  locale: string;
};

export function useMaterialAudio(
  document: MaterialAudioDocument,
  offlineConfig?: OfflineConfig,
) {
  const tts = useOfflineTts();
  const { profile, languageProfile } = useLocalWorkspace();
  const { id: materialId, contentVersion, segments } = document;
  const focused = useIsFocused();
  const active = useRef<{
    controller: AbortController;
    stop: () => Promise<void>;
    command: (
      command: PlayerCommand,
      value?: number,
    ) => Promise<AudioResult<PlayerSnapshot>>;
  } | null>(null);
  const mounted = useRef(false);
  const pendingStart = useRef<string | null>(null);
  const [startSegmentId, setStartSegmentId] = useState<string>();
  const [quotaResume, setQuotaResume] = useState<QuotaResume | null>(null);
  const [playback, setPlayback] = useState<{
    progress: MaterialAudioProgress;
    lastPlayed: MaterialAudioProgress | null;
  } | null>(null);
  const progress = playback?.progress;
  const lastPlayed = playback?.lastPlayed;
  const [complete, setComplete] = useState<{
    played: number;
    skipped: number;
  } | null>(null);
  const [error, setError] = useState<AudioFailure | null>(null);
  const [speed, setSpeed] = useState<number>(1);
  const activeRate = useRef(1);
  const [loop, setLoop] = useState(false);
  const loopRef = useRef(false);
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const [durationList, setDurationList] = useState<number[] | null>(null);
  const seekRequest = useRef<MaterialAudioPosition | null>(null);
  const controlPending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [playingTrial, setPlayingTrial] = useState(false);
  const voice = languageProfile.preferredVoice ?? sampleAudioDefaultVoice;
  const locale = languageProfile.locale;
  const pendingQuota =
    quotaResume?.voice === voice && quotaResume.locale === locale
      ? quotaResume
      : null;
  const requestCount = useMemo(
    () =>
      offlineConfig
        ? 0
        : planArticleSpeechFrom(document, startSegmentId).length,
    [document, offlineConfig, startSegmentId],
  );
  const sentenceSources = useMemo(
    () =>
      segments.map(segment => ({
        materialId,
        contentVersion,
        segmentId: segment.id,
        text: segment.text,
      })),
    [segments, materialId, contentVersion],
  );
  const trialAvailable =
    !offlineConfig && geminiTrialText(sentenceSources) !== null;

  const interrupt = useCallback(() => {
    const job = active.current;
    if (job && !job.controller.signal.aborted) {
      job.controller.abort();
      job.stop().catch(() => {});
    }
  }, []);
  const stop = useCallback(() => {
    pendingStart.current = null;
    interrupt();
  }, [interrupt]);

  useEffect(() => {
    mounted.current = true;
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') stop();
    });
    return () => {
      mounted.current = false;
      listener.remove();
      stop();
    };
  }, [stop]);

  useEffect(() => {
    if (!focused) stop();
  }, [focused, stop]);

  async function run(
    generateMissing: boolean,
    fromSegmentId = startSegmentId,
    startIndex = 0,
    trial = false,
  ) {
    if (
      active.current ||
      !focused ||
      AppState.currentState === 'background' ||
      AppState.currentState === 'inactive'
    )
      return;
    const legacy = composeSampleAudio(
      {
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      },
      locale,
      voice,
    );
    const player = offlineConfig ? localApp.offlinePlayer : legacy.player;
    const audio = offlineConfig
      ? {
          read: (source: Parameters<typeof tts.readSentence>[0]) =>
            tts.readSentence(source, offlineConfig),
          generate: (
            source: Parameters<typeof tts.generateSentence>[0],
            signal: AbortSignal,
          ) => tts.generateSentence(source, offlineConfig, signal),
        }
      : legacy.audio;
    const session = `material-audio-${++sequence}`;
    const controller = new AbortController();
    active.current = {
      controller,
      stop: () => player.stop(session),
      command: (command, value) => player.command(session, command, value),
    };
    pausedRef.current = false;
    seekRequest.current = null;
    setPaused(false);
    setDurationList(null);
    setBusy(true);
    setPlayingTrial(trial);
    setError(null);
    setComplete(null);
    if (generateMissing && !trial) setQuotaResume(null);
    const initialSource = fromSegmentId
      ? segments.find(segment => segment.id === fromSegmentId)
      : segments[0];
    if (initialSource)
      setPlayback({
        lastPlayed: null,
        progress: {
          index: 0,
          total: segments.length,
          source: {
            materialId,
            contentVersion,
            segmentId: initialSource.id,
            text: initialSource.text,
          },
          preparing: true,
        },
      });
    const { signal } = controller;
    const sources: SampleAudioSource[] = [];
    const prepared = new Map<SampleAudioSource, SampleAudioAsset>();
    const trialResult = trial
      ? await legacy.prepareGeminiArticleTrial(
          sentenceSources,
          signal,
          !generateMissing,
        )
      : null;
    if (trialResult?.kind === 'right') {
      const offset = fromSegmentId
        ? sentenceSources.findIndex(
            source => source.segmentId === fromSegmentId,
          )
        : 0;
      sentenceSources.slice(Math.max(0, offset)).forEach((source, index) => {
        sources.push(source);
        prepared.set(source, trialResult.value[Math.max(0, offset) + index]);
      });
    } else if (!trial && offlineConfig) {
      const startIndex = fromSegmentId
        ? segments.findIndex(segment => segment.id === fromSegmentId)
        : 0;
      if (startIndex >= 0) sources.push(...sentenceSources.slice(startIndex));
    } else if (!trial) {
      const plan = planArticleSpeechFrom(document, fromSegmentId);
      for (const { source, sentences } of plan.slice(startIndex)) {
        if (signal.aborted) break;
        if (!generateMissing) {
          const cached = await audio.read(source);
          if (
            cached.kind === 'right' &&
            !cached.value &&
            sentences.length > 1
          ) {
            sources.push(...sentences);
            continue;
          }
          if (cached.kind === 'right' && cached.value)
            prepared.set(source, cached.value);
        }
        sources.push(source);
      }
    }
    if ((!generateMissing || trial) && sources.length > 0) {
      for (const source of sources) {
        if (signal.aborted) break;
        if (prepared.has(source)) continue;
        const cached = await audio.read(source);
        if (cached.kind === 'left' || !cached.value) break;
        prepared.set(source, cached.value);
      }
      if (
        mounted.current &&
        prepared.size === sources.length &&
        !signal.aborted
      ) {
        setDurationList(
          sources.map(source => prepared.get(source)!.durationMs),
        );
      }
    }
    let currentIndex = 0;
    const result =
      trialResult?.kind === 'left'
        ? trialResult
        : await playMaterial({
            audio: {
              ...audio,
              read: async source => {
                const asset = prepared.get(source);
                return asset
                  ? { kind: 'right', value: asset }
                  : trial
                  ? { kind: 'right', value: null }
                  : audio.read(source);
              },
            },
            player,
            sources,
            session,
            signal,
            generateMissing: generateMissing && !offlineConfig && !trial,
            speed: () => activeRate.current,
            loop: () => loopRef.current,
            stopAtGap: offlineConfig !== undefined || trial,
            requireFirstSource: fromSegmentId !== undefined,
            isPaused: () => pausedRef.current,
            takeSeek: () => {
              const request = seekRequest.current;
              seekRequest.current = null;
              return request;
            },
            onProgress: update => {
              currentIndex = update.index;
              if (mounted.current && !signal.aborted) {
                setPlayback(previous => ({
                  progress: update,
                  // Keep the last native position visible while loading another file.
                  lastPlayed: update.preparing
                    ? previous?.lastPlayed ?? null
                    : update,
                }));
              }
            },
            wait: () => new Promise(resolve => setTimeout(resolve, 300)),
          });
    active.current = null;
    if (!mounted.current) return;
    setPaused(false);
    setBusy(false);
    setPlayback(null);
    const next = pendingStart.current;
    pendingStart.current = null;
    if (next) {
      // Release the old native session before a jump loads another file.
      void run(false, next, 0, trial);
      return;
    }
    if (signal.aborted) return;
    if (result.kind === 'right') setComplete(result.value);
    else {
      const { error: failure } = result;
      const blocked = sources[currentIndex];
      if (
        generateMissing &&
        failure.code === 'ai' &&
        failure.reason === 'quota' &&
        blocked
      ) {
        // Preserve the exact chunk index. A long sentence can have several chunks with the same segment ID.
        setQuotaResume({
          index: startIndex + currentIndex,
          segmentId: blocked.segmentId,
          fromSegmentId,
          voice,
          locale,
        });
      }
      setError(failure);
    }
  }

  const timeline =
    durationList && lastPlayed?.positionMs !== undefined
      ? {
          totalMs: durationList.reduce((sum, duration) => sum + duration, 0),
          elapsedMs: durationList
            .slice(0, lastPlayed.index)
            .reduce((sum, duration) => sum + duration, lastPlayed.positionMs),
        }
      : null;

  async function seekElapsed(elapsedMs: number) {
    const session = active.current;
    if (!session || progress?.preparing !== false || !progress.durationMs)
      return;
    const target =
      durationList && timeline
        ? locateMaterialAudioPosition(durationList, elapsedMs)
        : {
            index: progress.index,
            positionMs: Math.max(
              0,
              Math.min(progress.durationMs - 1, elapsedMs),
            ),
          };
    if (!target) return;
    if (target.index !== progress.index) {
      seekRequest.current = target;
    } else {
      const result = await session.command('seek', target.positionMs);
      if (active.current === session && result.kind === 'left')
        setError(result.error);
    }
  }

  return {
    progress,
    lastPlayed,
    paused,
    timeline,
    complete,
    error,
    speed,
    loop,
    busy,
    playingTrial,
    trialAvailable,
    runTrial() {
      if (trialAvailable) void run(true, startSegmentId, 0, true);
    },
    startSegmentId,
    requestCount: pendingQuota
      ? requestCount - pendingQuota.index
      : requestCount,
    quotaResumeSegmentId: pendingQuota?.segmentId,
    resumeAfterQuota() {
      if (pendingQuota)
        void run(true, pendingQuota.fromSegmentId, pendingQuota.index);
    },
    run,
    stop,
    jumpToSentence(segmentId: string) {
      if (!segments.some(segment => segment.id === segmentId)) return;
      setStartSegmentId(segmentId);
      setQuotaResume(null);
      if (active.current) {
        pendingStart.current = segmentId;
        interrupt();
      } else {
        void run(false, segmentId, 0, playingTrial);
      }
    },
    clearStart() {
      setStartSegmentId(undefined);
      setQuotaResume(null);
      setError(null);
      setComplete(null);
    },
    setSpeed(value: number) {
      activeRate.current = value;
      setSpeed(value);
      if (progress && !progress.preparing)
        active.current?.command('speed', value);
    },
    toggleLoop() {
      const next = !loopRef.current;
      loopRef.current = next;
      setLoop(next);
    },
    async togglePause() {
      const session = active.current;
      if (!session || controlPending.current || progress?.preparing !== false)
        return;
      controlPending.current = true;
      const previous = pausedRef.current;
      if (!previous) pausedRef.current = true;
      try {
        const result = await session.command(previous ? 'play' : 'pause');
        if (active.current !== session || session.controller.signal.aborted)
          return;
        pausedRef.current = result.kind === 'left' ? previous : !previous;
        setPaused(pausedRef.current);
        if (result.kind === 'left') setError(result.error);
      } finally {
        controlPending.current = false;
      }
    },
    async rewindSection() {
      const session = active.current;
      if (!session || progress?.preparing !== false) return;
      const result = await session.command('seek', 0);
      if (active.current === session && result.kind === 'left')
        setError(result.error);
    },
    seekElapsed,
  };
}
