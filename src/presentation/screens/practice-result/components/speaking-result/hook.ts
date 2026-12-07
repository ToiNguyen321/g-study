import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { composeRecording } from '@/di/recording';
import type { ReaderDocument } from '@/domain/entities/reader/reader';
import type {
  SpeakingError,
  SpeakingResult,
  SpeakingSnapshot,
} from '@/domain/entities/speaking/speaking';
import { useSpeaking } from '@/presentation/hooks/use-speaking';
import { useReader } from '@/presentation/hooks/use-reader';

let sequence = 0;
export function useSpeakingResult(attemptId: string) {
  const navigation = useNavigation();
  const speaking = useSpeaking();
  const reader = useReader();
  const { profile, languageProfile } = useLocalWorkspace();
  const { player } = useMemo(
    () =>
      composeRecording({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
  const focused = useIsFocused();
  const [result, setResult] = useState<SpeakingResult<SpeakingSnapshot> | null>(
    null,
  );
  const [document, setDocument] = useState<ReaderDocument | null>(null);
  const [error, setError] = useState<SpeakingError | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [request, setRequest] = useState(0);
  const [foreground, setForeground] = useState(
    AppState.currentState !== 'background',
  );
  const session = useRef<{
    id: string;
    controller: AbortController;
    pending: boolean;
  } | null>(null);
  const stopPreview = useCallback(() => {
    const active = session.current;
    if (!active || active.pending) return;
    void player
      .stop(active.id)
      .then(() => {
        if (session.current === active && !active.controller.signal.aborted)
          setPlaying(false);
      })
      .catch(() => {
        if (session.current === active && !active.controller.signal.aborted)
          setError({ code: 'missing' });
      });
  }, [player]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') session.current?.controller.abort();
      setForeground(state === 'active');
    });
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!focused || !foreground) return;
    const current = {
      id: `speaking-result-${++sequence}`,
      controller: new AbortController(),
      pending: false,
    };
    session.current = current;
    setBusy(false);
    setPlaying(false);
    setConfirm(false);
    setError(null);
    const { signal } = current.controller;
    speaking
      .readResult(attemptId)
      .then(async value => {
        if (signal.aborted) return;
        setResult(value);
        if (value.kind === 'right') {
          const source = await reader.read(value.value.attempt.materialId);
          if (!signal.aborted)
            setDocument(source.kind === 'right' ? source.value : null);
        }
      })
      .catch(() => {
        if (!signal.aborted) setError({ code: 'storage' });
      });
    return () => {
      current.controller.abort();
      session.current = null;
      player.stop(current.id).catch(() => {
        // Native lifecycle cleanup also releases playback after blur/background.
      });
    };
  }, [focused, foreground, request, speaking, reader, attemptId, player]);

  useEffect(() => {
    if (!playing) return;
    let polling = false;
    const timer = setInterval(async () => {
      const current = session.current;
      if (
        !current ||
        current.pending ||
        current.controller.signal.aborted ||
        polling
      )
        return;
      polling = true;
      try {
        const state = await player.command(current.id, 'snapshot');
        if (!current.controller.signal.aborted)
          setPlaying(state.kind === 'right' && state.value.playing);
      } finally {
        polling = false;
      }
    }, 350);
    return () => clearInterval(timer);
  }, [playing, player]);

  async function play() {
    const current = session.current;
    if (
      !current ||
      current.pending ||
      current.controller.signal.aborted ||
      sampleBusy ||
      result?.kind !== 'right'
    )
      return;
    current.pending = true;
    setBusy(true);
    setError(null);
    try {
      if (playing) {
        await player.stop(current.id);
        if (!current.controller.signal.aborted) setPlaying(false);
      } else {
        const loaded = await player.load(
          current.id,
          result.value.attempt.asset.fileId,
        );
        if (current.controller.signal.aborted) return;
        if (loaded.kind === 'left') {
          setError({
            code: loaded.error.code === 'missing' ? 'missing' : 'storage',
          });
          return;
        }
        const started = await player.command(current.id, 'play');
        if (current.controller.signal.aborted) return;
        if (started.kind === 'left') setError({ code: 'missing' });
        else setPlaying(started.value.playing);
      }
    } catch {
      if (!current.controller.signal.aborted) setError({ code: 'storage' });
    } finally {
      current.pending = false;
      if (!current.controller.signal.aborted) setBusy(false);
    }
  }
  async function grade() {
    const current = session.current;
    if (
      !confirm ||
      !current ||
      current.pending ||
      current.controller.signal.aborted ||
      result?.kind !== 'right'
    )
      return;
    current.pending = true;
    setBusy(true);
    setConfirm(false);
    setError(null);
    const { signal } = current.controller;
    try {
      await player.stop(current.id);
      if (signal.aborted) return;
      setPlaying(false);
      const graded = await speaking.grade(attemptId, {
        signal,
        discloseExternalProcessing: true,
        sendRecording: true,
      });
      if (signal.aborted) return;
      if (graded.kind === 'left') setError(graded.error);
      else {
        const refreshed = await speaking.readResult(attemptId);
        if (!signal.aborted) setResult(refreshed);
      }
    } catch {
      if (!signal.aborted) setError({ code: 'ai', reason: 'unavailable' });
    } finally {
      current.pending = false;
      if (!signal.aborted) setBusy(false);
    }
  }
  const attempt = result?.kind === 'right' ? result.value.attempt : null;
  const position =
    attempt && document?.contentVersion === attempt.contentVersion
      ? document.segments.findIndex(item => item.id === attempt.segmentId)
      : -1;
  const next = position >= 0 ? document?.segments[position + 1] : undefined;
  function open(segmentId: string) {
    if (attempt)
      navigation.navigate(
        'Recording',
        { materialId: attempt.materialId, segmentId },
        { pop: true },
      );
  }
  return {
    result,
    error,
    busy,
    playing,
    sampleBusy,
    setSampleBusy,
    confirm,
    requestGrade: () => setConfirm(true),
    cancelGrade: () => setConfirm(false),
    grade,
    play,
    stopPreview,
    canRepeat: position >= 0,
    repeat: () => {
      if (attempt) open(attempt.segmentId);
    },
    next,
    goNext: () => {
      if (next) open(next.id);
    },
    back: navigation.goBack,
    retry: () => {
      setResult(null);
      setRequest(value => value + 1);
    },
  };
}
