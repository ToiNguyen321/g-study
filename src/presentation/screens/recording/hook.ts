import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { composeRecording } from '@/di/recording';
import {
  pronunciationResources,
  composePronunciation,
} from '@/di/pronunciation';
import type { PronunciationError } from '@/domain/entities/pronunciation/pronunciation';
import { translate } from '@/locales/i18n';
import type {
  ReaderLocation,
  ReaderSegment,
} from '@/domain/entities/reader/reader';
import type {
  RecordingDraft,
  RecordingError,
} from '@/domain/entities/recording/recording';
import { useSpeaking } from '@/presentation/hooks/use-speaking';
import type {
  SpeakingError,
  SpeakingAttempt,
} from '@/domain/entities/speaking/speaking';

import { useReader } from '@/presentation/hooks/use-reader';

type Operation = 'start' | 'finish' | 'cancel' | 'play' | 'submit' | 'assess';
export type RecordingParams = { materialId: string; segmentId: string };
let sessionSequence = 0;

export function useRecordingViewModel({
  materialId,
  segmentId,
}: RecordingParams) {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const reader = useReader();
  const speaking = useSpeaking();
  const [mode, setMode] = useState<'listenRepeat' | 'readAloud'>('readAloud');
  const [sampleBusy, setSampleBusy] = useState(false);
  const [submitError, setSubmitError] = useState<SpeakingError | null>(null);
  const [history, setHistory] = useState<SpeakingAttempt[]>([]);
  const [historyPage, setHistoryPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [historyError, setHistoryError] = useState<SpeakingError | null>(null);
  const [historyRequest, setHistoryRequest] = useState(0);
  useEffect(() => {
    if (!focused) return;
    let active = true;
    speaking.history(materialId, historyPage).then(result => {
      if (!active) return;
      if (result.kind === 'left') setHistoryError(result.error);
      else {
        setHistory(result.value.items);
        setHasMore(result.value.hasMore);
        setHistoryError(null);
      }
    });
    return () => {
      active = false;
    };
  }, [focused, speaking, materialId, historyPage, historyRequest]);
  const { profile, languageProfile } = useLocalWorkspace();
  const { recording, player, openSettings } = useMemo(
    () =>
      composeRecording({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
  const pronunciation = useMemo(
    () =>
      composePronunciation({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
  /** The recording CTA owns grading until it settles. Navigation cannot consume
   * or cancel its one-shot intent before native scoring actually starts. */
  const openSubmittedResult = useCallback(
    async (attemptId: string, assess: boolean, signal: AbortSignal) => {
      let pronunciationError: PronunciationError['code'] | undefined;
      if (assess) {
        setBusy('assess');
        try {
          const jobId = await pronunciation.createJobId();
          if (signal.aborted) return;
          const result = await pronunciation.assess(attemptId, {
            jobId,
            summary: translate('pronunciation.savedSummary'),
            signal,
          });
          if (result.kind === 'left') pronunciationError = result.error.code;
        } catch {
          pronunciationError = 'engineError';
        }
      }
      if (!signal.aborted)
        navigation.navigate('PracticeResult', {
          attemptId,
          ...(pronunciationError ? { pronunciationError } : {}),
        });
    },
    [navigation, pronunciation],
  );
  const [foreground, setForeground] = useState(
    AppState.currentState !== 'background',
  );
  const [location, setLocation] = useState<ReaderLocation | null>(null);
  const [segment, setSegment] = useState<ReaderSegment | null>(null);
  const [draft, setDraft] = useState<RecordingDraft | null | undefined>();
  const [elapsed, setElapsed] = useState(0);
  const [capturing, setCapturing] = useState(false);
  const captureActive = useRef(false);
  captureActive.current = capturing;
  const [interrupted, setInterrupted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState<Operation | null>(null);
  const [error, setError] = useState<RecordingError | null>(null);
  const [cleanupFailed, setCleanupFailed] = useState(false);
  const [request, setRequest] = useState(0);
  const current = useRef<{
    id: string;
    controller: AbortController;
    pending: boolean;
    action: number;
  } | null>(null);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => {
      // A permission dialog may temporarily make the app inactive on iOS.
      if (next === 'background') {
        if (captureActive.current) setInterrupted(true);
        current.current?.controller.abort();
        setForeground(false);
      } else if (next === 'active') setForeground(true);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!focused || !foreground) return;
    const session = {
      id: `recording-${++sessionSequence}`,
      controller: new AbortController(),
      pending: false,
      action: 0,
    };
    current.current = session;
    const { signal } = session.controller;
    setDraft(undefined);
    setLocation(null);
    setSegment(null);
    setBusy(null);
    setCapturing(false);
    setPlaying(false);
    setElapsed(0);
    async function load() {
      const document = await reader.read(materialId);
      if (signal.aborted) return;
      if (document.kind === 'left') {
        setError(document.error.code === 'storage' ? 'storage' : 'stale');
        return;
      }
      const source = document.value.segments.find(
        item => item.id === segmentId,
      );
      if (!source) {
        setError('stale');
        return;
      }
      const activeLocation = {
        materialId,
        segmentId,
        contentVersion: document.value.contentVersion,
      };
      const stored = await recording.read(activeLocation);
      if (signal.aborted) return;
      if (stored.kind === 'left') setError(stored.error.code);
      else {
        setLocation(activeLocation);
        setSegment(source);
        setDraft(stored.value);
        if (stored.value) setMode(stored.value.mode);
      }
    }
    load().catch(() => {
      if (!signal.aborted) setError('storage');
    });
    return () => {
      current.current = null;
      session.controller.abort();
      Promise.allSettled([
        recording.cancel(session.id),
        player.stop(session.id),
      ]);
    };
  }, [
    focused,
    foreground,
    materialId,
    segmentId,
    reader,
    recording,
    player,
    request,
  ]);

  const finish = useCallback(
    async (assessPronunciation = false) => {
      const session = current.current;
      if (
        !capturing ||
        !session ||
        session.pending ||
        !location ||
        session.controller.signal.aborted
      )
        return;
      session.pending = true;
      session.action++;
      setBusy('finish');
      setError(null);
      const {
        id,
        controller: { signal },
      } = session;
      try {
        const result = await recording.finish(
          location,
          id,
          draft?.asset.fileId ?? null,
          signal,
          mode,
        );
        if (signal.aborted) return;
        if (result.kind === 'left') setError(result.error.code);
        else {
          setCapturing(false);
          setDraft({
            asset: result.value.asset,
            available: true,
            mode: result.value.mode,
          });
          setCleanupFailed(result.value.cleanupFailed);
          if (assessPronunciation) {
            // Persist the verified recording and submitted attempt before requesting scoring.
            // Failure leaves the draft available; scoring failure belongs to the result screen.
            setBusy('submit');
            const saved = await speaking.submit(
              location,
              result.value.asset.fileId,
              result.value.mode,
            );
            if (signal.aborted) return;
            if (saved.kind === 'left') setSubmitError(saved.error);
            else await openSubmittedResult(saved.value.id, true, signal);
          }
        }
      } catch {
        if (!signal.aborted) setError('storage');
      } finally {
        session.pending = false;
        if (!signal.aborted) {
          setCapturing(false);
          setBusy(null);
        }
      }
    },
    [
      capturing,
      draft,
      location,
      recording,
      mode,
      speaking,
      openSubmittedResult,
    ],
  );

  useEffect(() => {
    if ((!capturing && !playing) || !focused || !foreground) return;
    let polling = false;
    const timer = setInterval(async () => {
      const session = current.current;
      if (
        !session ||
        session.pending ||
        polling ||
        session.controller.signal.aborted
      )
        return;
      const action = session.action;
      polling = true;
      try {
        if (capturing) {
          const result = await recording.state(session.id);
          if (session.controller.signal.aborted || session.action !== action)
            return;
          if (result.kind === 'left') {
            setError(result.error.code);
            setCapturing(false);
          } else {
            setElapsed(result.value.durationMs);
            if (result.value.finished) await finish();
          }
        } else {
          const result = await player.command(session.id, 'snapshot');
          if (session.controller.signal.aborted || session.action !== action)
            return;
          setPlaying(result.kind === 'right' && result.value.playing);
          if (result.kind === 'left' && result.error.code !== 'cancelled')
            setError('unavailable');
        }
      } finally {
        polling = false;
      }
    }, 250);
    return () => clearInterval(timer);
  }, [capturing, playing, focused, foreground, recording, player, finish]);

  async function run(
    operation: Exclude<Operation, 'finish' | 'assess'>,
    assessPronunciation = false,
  ) {
    const session = current.current;
    if (
      !session ||
      session.pending ||
      sampleBusy ||
      session.controller.signal.aborted
    )
      return;
    session.pending = true;
    session.action++;
    setError(null);
    setSubmitError(null);
    setCleanupFailed(false);
    setBusy(operation);
    const {
      id,
      controller: { signal },
    } = session;
    try {
      if (operation === 'submit') {
        if (!location || !draft?.available || capturing) return;
        await player.stop(id);
        if (signal.aborted) return;
        const saved = await speaking.submit(
          location,
          draft.asset.fileId,
          draft.mode,
        );
        if (signal.aborted) return;
        if (saved.kind === 'left') setSubmitError(saved.error);
        else
          await openSubmittedResult(
            saved.value.id,
            assessPronunciation,
            signal,
          );
      } else if (operation === 'start') {
        setInterrupted(false);
        await player.stop(id);
        if (signal.aborted) return;
        setPlaying(false);
        const result = await recording.start(id, signal);
        if (signal.aborted) return;
        if (result.kind === 'left') setError(result.error.code);
        else {
          setElapsed(0);
          setCapturing(true);
        }
      } else if (operation === 'cancel') {
        await recording.cancel(id);
        if (!signal.aborted) setCapturing(false);
      } else if (playing) {
        await player.stop(id);
        if (!signal.aborted) setPlaying(false);
      } else if (draft?.available) {
        const loaded = await player.load(id, draft.asset.fileId);
        if (signal.aborted) return;
        if (loaded.kind === 'left') {
          if (loaded.error.code === 'missing')
            setDraft({ ...draft, available: false });
          else setError('unavailable');
          return;
        }
        const played = await player.command(id, 'play');
        if (signal.aborted) return;
        if (played.kind === 'left') setError('unavailable');
        else setPlaying(played.value.playing);
      }
    } catch {
      if (!signal.aborted) setError('unavailable');
    } finally {
      session.pending = false;
      if (!signal.aborted) setBusy(null);
    }
  }

  return {
    segment,
    mode,
    setMode,
    sampleBusy,
    setSampleBusy,
    submitError,
    history,
    historyPage,
    hasMore,
    historyError,
    retryHistory: () => setHistoryRequest(value => value + 1),
    pageHistory: (delta: number) => {
      setHistory([]);
      setHistoryPage(value => Math.max(0, value + delta));
    },
    openResult: (attemptId: string) =>
      navigation.navigate('PracticeResult', { attemptId }),
    location,
    draft,
    elapsed,
    capturing,
    interrupted,
    playing,
    busy,
    error,
    cleanupFailed,
    finish: () => finish(),
    finishAndAssess: () => finish(true),
    submitAndAssess: () => run('submit', true),
    pronunciationAvailable: pronunciationResources.runtime.available,
    run,
    back: navigation.goBack,
    retry: () => {
      setError(null);
      setRequest(value => value + 1);
    },
    settings: async () => {
      const result = await openSettings();
      if (result.kind === 'left') setError(result.error.code);
    },
  };
}
