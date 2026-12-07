import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { composeSampleAudio } from '@/di/sample-audio';
import { createSentenceAlignment } from '@/domain/use-cases/audio/sentence-alignment';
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
import {
  formatQueueItemLabel,
  playMaterialQueue,
} from '@/domain/use-cases/audio/play-material-queue';
import type { MaterialQueueSessionHandle } from '@/domain/use-cases/audio/play-material-queue';
import type {
  MaterialQueueCommand,
  MaterialQueueSnapshot,
} from '@/domain/services/audio-ports';
import {
  planArticleSpeech,
  planArticleSpeechFrom,
} from '@/domain/use-cases/audio/chunk-text';
import { geminiTrialText } from '@/domain/use-cases/audio/gemini-article-trial';
import type {
  MaterialAudioPosition,
  MaterialAudioProgress,
} from '@/domain/use-cases/audio/play-material';
import { translate } from '@/locales/i18n';
import { useOfflineTts } from '@/presentation/hooks/use-offline-tts';

let sequence = 0;

export type MaterialAudioDocument = Pick<
  ReaderDocument,
  'id' | 'contentVersion' | 'segments'
> & {
  title?: string;
  translations?: ReadonlyMap<string, { text: string }>;
};

type QuotaResume = {
  index: number;
  segmentId: string;
  fromSegmentId?: string;
  voice: string;
  locale: string;
};

type MaterialAudioJob = {
  controller: AbortController;
  generationController: AbortController;
  keepOnBackground: boolean;
  isQueue: boolean;
  generating: boolean;
  queueHandle?: MaterialQueueSessionHandle;
  queueCompleteArticle: boolean;
  queueItemIndex: number;
  queueSegmentIds?: string[];
  stop: () => Promise<void>;
  command: (
    command: PlayerCommand,
    value?: number,
  ) => Promise<AudioResult<PlayerSnapshot>>;
  queueCommand?: (
    command: MaterialQueueCommand,
    value?: number,
  ) => Promise<AudioResult<MaterialQueueSnapshot>>;
};

export function useMaterialAudio(
  document: MaterialAudioDocument,
  offlineConfig?: OfflineConfig,
) {
  const tts = useOfflineTts();
  const { profile, languageProfile } = useLocalWorkspace();
  const { id: materialId, contentVersion, segments } = document;
  const focused = useIsFocused();
  const active = useRef<MaterialAudioJob | null>(null);
  const appState = useRef(AppState.currentState);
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
  const [confirmedPlaying, setConfirmedPlaying] = useState(false);
  const [durationList, setDurationList] = useState<number[] | null>(null);
  const [queueTimeline, setQueueTimeline] = useState<{
    elapsedMs: number;
    totalMs: number;
  } | null>(null);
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
      job.generationController.abort();
      job.controller.abort();
      job.queueHandle?.notifyForeground();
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
      appState.current = state;
      const job = active.current;
      if (!job) return;
      if (state === 'active') {
        job.queueHandle?.notifyForeground();
      } else if (job.isQueue) {
        // Stop foreground AI generation immediately on background while AVQueuePlayer continues cached prefix.
        job.generationController.abort();
        job.queueHandle?.abortGeneration();
        job.queueHandle?.notifyBackground();
      } else if (!job.keepOnBackground || job.generating) {
        stop();
      }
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

  useEffect(() => stop, [materialId, contentVersion, voice, locale, stop]);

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
    const queue = legacy.queue;
    const rawAudio = offlineConfig
      ? {
          read: (source: Parameters<typeof tts.readSentence>[0]) =>
            tts.readSentence(source, offlineConfig),
          generate: (
            source: Parameters<typeof tts.generateSentence>[0],
            signal: AbortSignal,
          ) => tts.generateSentence(source, offlineConfig, signal),
        }
      : legacy.audio;
    // The iOS bridge uses a separate session prefix to retain only this player.
    const keepOnBackground = Platform.OS === 'ios' && !trial;
    const session = `material-audio-${
      keepOnBackground ? 'background-' : ''
    }${++sequence}`;
    const controller = new AbortController();
    const generationController = new AbortController();
    const job: MaterialAudioJob = {
      controller,
      generationController,
      keepOnBackground,
      isQueue: false,
      generating: false,
      queueCompleteArticle: false,
      queueItemIndex: 0,
      stop: () => player.stop(session),
      command: (command, value) => player.command(session, command, value),
    };
    active.current = job;
    const sentenceAlignment = createSentenceAlignment({
      segments,
      signal: controller.signal,
      align:
        offlineConfig || trial ? async () => null : legacy.alignReferenceAudio,
      isBackground: () => appState.current !== 'active',
      onReady: () => {
        if (
          !mounted.current ||
          active.current !== job ||
          controller.signal.aborted
        )
          return;
        setPlayback(previous =>
          previous
            ? {
                progress: sentenceAlignment.project(previous.progress),
                lastPlayed: previous.lastPlayed
                  ? sentenceAlignment.project(previous.lastPlayed)
                  : null,
              }
            : previous,
        );
      },
    });
    const audio = {
      async read(source: SampleAudioSource) {
        const result = await rawAudio.read(source);
        if (result.kind === 'right')
          sentenceAlignment.remember(source, result.value);
        return result;
      },
      async generate(
        source: SampleAudioSource,
        generationSignal: AbortSignal,
        consent: boolean,
      ) {
        const result = await rawAudio.generate(
          source,
          generationSignal,
          consent,
        );
        if (result.kind === 'right')
          sentenceAlignment.remember(source, result.value);
        return result;
      },
    };
    pausedRef.current = false;
    seekRequest.current = null;
    setPaused(false);
    setDurationList(null);
    setQueueTimeline(null);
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
    const queueCapabilities = keepOnBackground
      ? await queue.capabilities()
      : { backgroundQueue: false, nowPlaying: false };
    if (controller.signal.aborted || active.current !== job) {
      if (mounted.current && active.current === null) {
        setBusy(false);
        setPlayback(null);
      }
      return;
    }
    const useNativeQueue =
      keepOnBackground && queueCapabilities.backgroundQueue;
    if (useNativeQueue) {
      job.isQueue = true;
      job.stop = () => queue.stop(session);
      job.queueCommand = (command, value) =>
        queue.control(session, command, value);
    }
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
    let queueBlockedIndex: number | undefined;
    let queueResult: AudioResult<{ played: number; skipped: number }> | null =
      null;
    if (useNativeQueue && !trial) {
      const sentencePrefix = translate('reader.sentence');
      const segmentIndexMap = new Map(
        segments.map((segment, idx) => [segment.id, idx + 1]),
      );
      let queueSources: SampleAudioSource[] = [];
      let queueLabels: string[] = [];
      let queueStartPlanIndex = 0;

      if (offlineConfig) {
        queueSources = [...sentenceSources];
        queueLabels = queueSources.map((_, idx) =>
          formatQueueItemLabel(
            sentencePrefix,
            idx + 1,
            idx + 1,
            segments.length,
          ),
        );
        const startIdx = fromSegmentId
          ? segments.findIndex(segment => segment.id === fromSegmentId)
          : 0;
        queueStartPlanIndex = Math.max(0, startIdx);
      } else {
        const fullPlan =
          fromSegmentId && generateMissing
            ? planArticleSpeechFrom(document, fromSegmentId)
            : planArticleSpeech(document);
        const rawStart = fromSegmentId ? startIndex : 0;
        for (const { source, sentences } of fullPlan.slice(rawStart)) {
          if (signal.aborted) break;
          if (!generateMissing) {
            const cached = await audio.read(source);
            if (
              cached.kind === 'right' &&
              !cached.value &&
              sentences.length > 1
            ) {
              for (const sentence of sentences) {
                const num = segmentIndexMap.get(sentence.segmentId) ?? 1;
                queueSources.push(sentence);
                queueLabels.push(
                  formatQueueItemLabel(
                    sentencePrefix,
                    num,
                    num,
                    segments.length,
                  ),
                );
              }
              continue;
            }
            if (cached.kind === 'right' && cached.value) {
              prepared.set(source, cached.value);
            }
          }
          const headNum = segmentIndexMap.get(source.segmentId) ?? 1;
          const tailNum = source.article?.lastSegmentId
            ? segmentIndexMap.get(source.article.lastSegmentId) ?? headNum
            : headNum;
          queueSources.push(source);
          queueLabels.push(
            formatQueueItemLabel(
              sentencePrefix,
              headNum,
              tailNum,
              segments.length,
            ),
          );
        }
        queueStartPlanIndex =
          fromSegmentId && !generateMissing
            ? Math.max(
                0,
                queueSources.findIndex(source => {
                  if (source.segmentId === fromSegmentId) return true;
                  const target = segmentIndexMap.get(fromSegmentId) ?? -1;
                  const first = segmentIndexMap.get(source.segmentId) ?? -1;
                  const last = source.article?.lastSegmentId
                    ? segmentIndexMap.get(source.article.lastSegmentId) ?? -1
                    : first;
                  return first >= 0 && target >= first && target <= last;
                }),
              )
            : 0;
      }

      const applyQueueSnapshot = (snap: MaterialQueueSnapshot) => {
        if (!mounted.current || signal.aborted) return;
        setConfirmedPlaying(snap.state === 'playing');
        job.queueItemIndex = snap.itemIndex;
        setQueueTimeline({
          elapsedMs: snap.timelinePositionMs,
          totalMs: snap.totalDurationMs,
        });
        const remotePaused =
          snap.state === 'paused' || snap.state === 'interrupted';
        if (remotePaused !== pausedRef.current) {
          pausedRef.current = remotePaused;
          setPaused(remotePaused);
        }
        if (snap.speed !== activeRate.current) {
          activeRate.current = snap.speed;
          setSpeed(snap.speed);
        }
        if (job.queueCompleteArticle && snap.repeatAll !== loopRef.current) {
          loopRef.current = snap.repeatAll;
          setLoop(snap.repeatAll);
        }
      };

      queueResult = await playMaterialQueue({
        audio: {
          clips: !offlineConfig
            ? async (source, asset) => {
                const clips = await sentenceAlignment.clips(source, asset);
                return (
                  clips?.map(clip => ({
                    ...clip,
                    label: formatQueueItemLabel(
                      sentencePrefix,
                      segmentIndexMap.get(clip.source.segmentId) ?? 1,
                      segmentIndexMap.get(clip.source.segmentId) ?? 1,
                      segments.length,
                    ),
                  })) ?? null
                );
              }
            : undefined,
          read: async source => {
            const asset = prepared.get(source);
            if (asset) {
              sentenceAlignment.remember(source, asset);
              return { kind: 'right', value: asset };
            }
            return audio.read(source);
          },
          generate: async (source, genSignal, consent) => {
            job.generating = true;
            try {
              return await audio.generate(source, genSignal, consent);
            } finally {
              job.generating = false;
            }
          },
        },
        queue,
        sources: queueSources,
        labels: queueLabels,
        session,
        signal,
        generationSignal: generationController.signal,
        startPlanIndex: queueStartPlanIndex,
        startSegmentId: !generateMissing ? fromSegmentId : undefined,
        generateMissing: generateMissing && !offlineConfig,
        speed: activeRate.current,
        loop: loopRef.current,
        getLoop: () => loopRef.current,
        stopAtGap: offlineConfig !== undefined,
        requireFirstSource: fromSegmentId !== undefined,
        isBackground: () =>
          appState.current === 'background' || appState.current === 'inactive',
        onPrefixChange: (durations, items, completeArticle) => {
          job.queueCompleteArticle = completeArticle;
          job.queueSegmentIds = items.map(item => item.source.segmentId);
          if (mounted.current && !signal.aborted) setDurationList(durations);
          if (typeof localApp.widgets === 'function' && !signal.aborted) {
            return localApp
              .widgets(
                { ownerId: profile.id, languageProfileId: languageProfile.id },
                locale,
              )
              .updateQueueMetadata({
                materialId,
                contentVersion,
                profileId: profile.id,
                title: document.title ?? '',
                items: items.map(item => ({
                  sentencePreview: item.source.text,
                  translationPreview:
                    document.translations?.get(item.source.segmentId)?.text ??
                    null,
                })),
              })
              .catch(() => {});
          }
        },
        onProgress: update => {
          currentIndex = update.index;
          if (mounted.current && !signal.aborted) {
            const projected = sentenceAlignment.project(update);
            setPlayback(previous => ({
              progress: projected,
              lastPlayed: update.preparing
                ? previous?.lastPlayed ?? null
                : projected,
            }));
          }
        },
        onSnapshot: applyQueueSnapshot,
        onReadyHandle: handle => {
          job.queueHandle = handle;
        },
        onGenerationBlocked: blockedIdx => {
          queueBlockedIndex = blockedIdx;
          currentIndex = blockedIdx;
        },
        wait: () => new Promise(resolve => setTimeout(resolve, 300)),
      });
      sources.splice(0, sources.length, ...queueSources);
    }

    const result =
      queueResult ??
      (trialResult?.kind === 'left'
        ? trialResult
        : await playMaterial({
            audio: {
              read: async source => {
                const asset = prepared.get(source);
                if (asset) sentenceAlignment.remember(source, asset);
                return asset
                  ? { kind: 'right', value: asset }
                  : trial
                  ? { kind: 'right', value: null }
                  : audio.read(source);
              },
              generate: async (source, generationSignal, consent) => {
                job.generating = true;
                try {
                  return await audio.generate(
                    source,
                    generationSignal,
                    consent,
                  );
                } finally {
                  job.generating = false;
                }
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
                const projected = sentenceAlignment.project(update);
                setPlayback(previous => ({
                  progress: projected,
                  // Keep the last native position visible while loading another file.
                  lastPlayed: update.preparing
                    ? previous?.lastPlayed ?? null
                    : projected,
                }));
              }
            },
            wait: () => new Promise(resolve => setTimeout(resolve, 300)),
            isBackground: () =>
              appState.current === 'background' ||
              appState.current === 'inactive',
          }));
    active.current = null;
    if (!mounted.current) return;
    setPaused(false);
    setBusy(false);
    setPlayback(null);
    setQueueTimeline(null);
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
      const blockedIdx = queueBlockedIndex ?? currentIndex;
      const blocked = sources[blockedIdx];
      if (
        generateMissing &&
        failure.code === 'ai' &&
        failure.reason === 'quota' &&
        blocked
      ) {
        // Preserve the exact chunk index. A long sentence can have several chunks with the same segment ID.
        setQuotaResume({
          index:
            queueBlockedIndex !== undefined
              ? blockedIdx
              : startIndex + blockedIdx,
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
    queueTimeline ??
    (durationList && lastPlayed?.positionMs !== undefined
      ? {
          totalMs: durationList.reduce((sum, duration) => sum + duration, 0),
          elapsedMs: durationList
            .slice(0, lastPlayed.index)
            .reduce((sum, duration) => sum + duration, lastPlayed.positionMs),
        }
      : null);

  async function seekElapsed(elapsedMs: number) {
    const session = active.current;
    if (!session || progress?.preparing !== false || !progress.durationMs)
      return;
    if (session.isQueue && session.queueCommand) {
      const result = await session.queueCommand('seek', elapsedMs);
      if (active.current === session) {
        if (result.kind === 'left') setError(result.error);
        else session.queueHandle?.syncCommand(result.value);
      }
      return;
    }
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
    confirmedPlaying:
      busy && !paused && progress?.preparing === false && confirmedPlaying,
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
      const session = active.current;
      const clipIndex = session?.queueSegmentIds?.indexOf(segmentId) ?? -1;
      if (session?.isQueue && session.queueCommand && clipIndex >= 0) {
        session.queueCommand('seekItem', clipIndex).then(result => {
          if (active.current !== session || session.controller.signal.aborted)
            return;
          if (result.kind === 'left') setError(result.error);
          else session.queueHandle?.syncCommand(result.value);
        });
        return;
      }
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
      const session = active.current;
      if (!session || !progress || progress.preparing) return;
      if (session.isQueue && session.queueCommand) {
        void session.queueCommand('speed', value).then(res => {
          if (active.current === session && res.kind === 'right') {
            session.queueHandle?.syncCommand(res.value);
          }
        });
      } else {
        void session.command('speed', value);
      }
    },
    toggleLoop() {
      const next = !loopRef.current;
      loopRef.current = next;
      setLoop(next);
      const session = active.current;
      if (session?.isQueue && session.queueCommand) {
        void session.queueCommand('repeat', next ? 1 : 0).then(res => {
          if (active.current === session && res.kind === 'right') {
            session.queueHandle?.syncCommand(res.value);
          }
        });
      }
    },
    async togglePause() {
      const session = active.current;
      if (!session || controlPending.current || progress?.preparing !== false)
        return;
      controlPending.current = true;
      const previous = pausedRef.current;
      if (!previous) pausedRef.current = true;
      try {
        if (session.isQueue && session.queueCommand) {
          const result = await session.queueCommand(
            previous ? 'play' : 'pause',
          );
          if (active.current !== session || session.controller.signal.aborted)
            return;
          pausedRef.current = result.kind === 'left' ? previous : !previous;
          setPaused(pausedRef.current);
          if (result.kind === 'left') setError(result.error);
          else session.queueHandle?.syncCommand(result.value);
        } else {
          const result = await session.command(previous ? 'play' : 'pause');
          if (active.current !== session || session.controller.signal.aborted)
            return;
          pausedRef.current = result.kind === 'left' ? previous : !previous;
          setPaused(pausedRef.current);
          if (result.kind === 'left') setError(result.error);
        }
      } finally {
        controlPending.current = false;
      }
    },
    async rewindSection() {
      const session = active.current;
      if (!session || progress?.preparing !== false) return;
      if (session.isQueue && session.queueCommand) {
        const result = await session.queueCommand(
          'seekItem',
          session.queueItemIndex,
        );
        if (active.current === session) {
          if (result.kind === 'left') setError(result.error);
          else session.queueHandle?.syncCommand(result.value);
        }
      } else {
        const result = await session.command('seek', 0);
        if (active.current === session && result.kind === 'left')
          setError(result.error);
      }
    },
    seekElapsed,
  };
}
