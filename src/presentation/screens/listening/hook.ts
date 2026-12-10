import {
  useIsFocused,
  useNavigation,
  usePreventRemove,
} from '@react-navigation/native';
import type { NavigationAction } from '@react-navigation/native';
import { useEffect, useMemo, useRef, useState } from 'react';

import type {
  DictationAttempt,
  DictationErrorCode,
  DictationResult,
} from '@/domain/entities/dictation/dictation';
import type { ReaderDocument } from '@/domain/entities/reader/reader';
import type { DictationHistory } from '@/domain/repositories/dictation-repository';
import { useDictation } from '@/presentation/hooks/use-dictation';
import { useReader } from '@/presentation/hooks/use-reader';

type Mode = 'listen' | 'dictation';
type Move = { index: number } | { action: NavigationAction };
export type ListeningParams = {
  materialId: string;
  segmentId: string;
  mode?: Mode;
  repeatFromAttemptId?: string;
};

export function useListeningViewModel(params: ListeningParams) {
  const { materialId } = params;
  const navigation = useNavigation();
  const focused = useIsFocused();
  const reader = useReader();
  const dictation = useDictation();
  const [document, setDocument] = useState<ReaderDocument | null>(null);
  const [loadError, setLoadError] = useState<DictationErrorCode | null>(null);
  const [segmentId, setSegmentId] = useState(params.segmentId);
  const [mode, setMode] = useState<Mode>(
    params.mode === 'dictation' ? 'dictation' : 'listen',
  );
  const [draft, setDraft] = useState<DictationResult<DictationAttempt> | null>(
    null,
  );
  const [repeat, setRepeat] = useState(
    params.repeatFromAttemptId !== undefined,
  );
  const [answer, setAnswer] = useState('');
  const [showTranscript, setShowTranscript] = useState(false);
  const [seenTranscript, setSeenTranscript] = useState(false);
  const [error, setError] = useState<DictationErrorCode | null>(null);
  const [busy, setBusy] = useState<'save' | 'reveal' | 'submit' | null>(null);
  const [confirmMove, setConfirmMove] = useState<Move | null>(null);
  const [pendingExit, setPendingExit] = useState<NavigationAction | null>(null);
  const [request, setRequest] = useState(0);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyRequest, setHistoryRequest] = useState(0);
  const [history, setHistory] =
    useState<DictationResult<DictationHistory> | null>(null);
  const pending = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    reader.read(materialId).then(result => {
      if (!active) return;
      if (result.kind === 'left') {
        const code = result.error.code;
        setLoadError(
          code === 'storage' || code === 'archived' ? code : 'notFound',
        );
      } else if (
        !result.value.segments.some(item => item.id === params.segmentId)
      ) {
        setLoadError('stale');
      } else {
        setDocument(result.value);
      }
    });
    return () => {
      active = false;
    };
  }, [materialId, params.segmentId, reader, request]);

  const index =
    document?.segments.findIndex(item => item.id === segmentId) ?? -1;
  const version = document?.contentVersion;
  const sourceText = document?.segments[index]?.text;
  const source = useMemo(
    () =>
      version === undefined || sourceText === undefined
        ? null
        : { materialId, segmentId, contentVersion: version, text: sourceText },
    [materialId, segmentId, version, sourceText],
  );

  useEffect(() => {
    if (mode !== 'dictation' || !source || draft !== null) return;
    let active = true;
    dictation.open(source, repeat).then(async result => {
      if (!active) return;
      const opened =
        result.kind === 'right' &&
        result.value.status === 'draft' &&
        seenTranscript &&
        !result.value.transcriptRevealed
          ? await dictation.reveal(result.value)
          : result;
      if (!active) return;
      setDraft(opened);
      setAnswer(opened.kind === 'right' ? opened.value.userAnswer : '');
    });
    return () => {
      active = false;
    };
  }, [mode, source, draft, repeat, dictation, seenTranscript]);

  useEffect(() => {
    if (!focused || mode !== 'dictation') return;
    let active = true;
    dictation.history(materialId, historyPage).then(result => {
      if (active) setHistory(result);
    });
    return () => {
      active = false;
    };
  }, [dictation, focused, materialId, mode, historyPage, historyRequest]);

  const attempt = draft?.kind === 'right' ? draft.value : null;
  const dirty = attempt?.status === 'draft' && answer !== attempt.userAnswer;
  usePreventRemove(!pendingExit && (dirty || busy !== null), ({ data }) => {
    if (!pending.current) setConfirmMove({ action: data.action });
  });
  useEffect(() => {
    if (pendingExit) navigation.dispatch(pendingExit);
  }, [navigation, pendingExit]);

  function selectMode(value: Mode) {
    if (pending.current || value === mode) return;
    setMode(value);
    setShowTranscript(false);
  }

  function selectSegment(position: number) {
    const next = document?.segments[position];
    if (!next) return;
    setSegmentId(next.id);
    setDraft(null);
    setRepeat(false);
    setAnswer('');
    // Listening reveal is a session preference; dictation starts each sentence
    // hidden and tracks assistance for that sentence only.
    if (mode === 'dictation') setShowTranscript(false);
    setSeenTranscript(mode === 'listen' && showTranscript);
    setError(null);
  }

  function move(position: number) {
    if (pending.current) return;
    if (dirty) setConfirmMove({ index: position });
    else selectSegment(position);
  }

  function discard() {
    if (!confirmMove) return;
    if ('action' in confirmMove) setPendingExit(confirmMove.action);
    else selectSegment(confirmMove.index);
    setConfirmMove(null);
  }

  function openResult(id: string) {
    navigation.navigate('PracticeResult', { attemptId: id });
  }

  async function write(action: 'save' | 'reveal' | 'submit') {
    if (
      !attempt ||
      attempt.status !== 'draft' ||
      pending.current ||
      confirmMove
    )
      return;
    pending.current = true;
    setBusy(action);
    setError(null);
    try {
      const updated =
        action === 'submit'
          ? await dictation.submit(attempt, answer, seenTranscript)
          : action === 'save'
          ? await dictation.saveDraft(attempt, answer, seenTranscript)
          : await dictation.reveal(attempt);
      if (!mounted.current) return;
      if (updated.kind === 'left') {
        setError(updated.error.code);
        return;
      }
      setDraft(updated);
      if (action === 'reveal') {
        setShowTranscript(true);
        setSeenTranscript(true);
      } else {
        setAnswer(updated.value.userAnswer);
        if (action === 'submit') {
          setShowTranscript(false);
          openResult(updated.value.id);
        }
      }
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(null);
    }
  }

  function toggleTranscript() {
    if (showTranscript) {
      setShowTranscript(false);
    } else if (attempt?.status === 'draft' && !attempt.transcriptRevealed) {
      return write('reveal');
    } else {
      setShowTranscript(true);
      setSeenTranscript(true);
    }
  }

  return {
    source,
    index,
    total: document?.segments.length ?? 0,
    loadError,
    mode,
    draft,
    attempt,
    answer,
    dirty,
    showTranscript,
    seenTranscript,
    error,
    busy,
    confirmMove,
    history,
    historyPage,
    selectMode,
    move,
    discard,
    write,
    toggleTranscript,
    openResult,
    stay: () => setConfirmMove(null),
    back: navigation.goBack,
    openOfflineAudio: () =>
      navigation.navigate('OfflineLessonAudio', { materialId }),
    changeAnswer: (value: string) => {
      setAnswer(value);
      setError(null);
    },
    restart: () => {
      setDraft(null);
      setRepeat(true);
      setShowTranscript(false);
      setSeenTranscript(false);
      setError(null);
    },
    retryDraft: () => setDraft(null),
    retryDocument: () => {
      setLoadError(null);
      setDocument(null);
      setRequest(value => value + 1);
    },
    retryHistory: () => setHistoryRequest(value => value + 1),
    pageHistory: (delta: number) => {
      setHistory(null);
      setHistoryPage(page => Math.max(0, page + delta));
    },
  };
}
