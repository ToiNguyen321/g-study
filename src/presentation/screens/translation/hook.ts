import {
  useIsFocused,
  useNavigation,
  usePreventRemove,
} from '@react-navigation/native';
import type { NavigationAction } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';

import type { ReaderDocument } from '@/domain/entities/reader/reader';
import type {
  TranslationAttempt,
  TranslationDirection,
} from '@/domain/entities/translation/translation';
import type {
  TranslationError,
  TranslationResult,
} from '@/domain/repositories/translation-repository';
import { useTranslationEditorOverlay } from '@/presentation/components/translation-editor/overlay';
import { useReader } from '@/presentation/hooks/use-reader';
import { useTranslation } from '@/presentation/hooks/use-translation';

type Change =
  | { direction: TranslationDirection }
  | { action: NavigationAction };

export type TranslationParams = {
  materialId: string;
  segmentId: string;
  direction?: TranslationDirection;
  repeatFromAttemptId?: string;
};

export function useTranslationViewModel(params: TranslationParams) {
  const { materialId, segmentId } = params;
  const navigation = useNavigation();
  const reader = useReader();
  const translation = useTranslation();
  const openEditor = useTranslationEditorOverlay();
  const overlay = useRef<{ dismiss(): void } | null>(null);
  const [document, setDocument] = useState<ReaderDocument | null>(null);
  const [documentError, setDocumentError] = useState<TranslationError | null>(
    null,
  );
  const [direction, setDirection] = useState<TranslationDirection>(
    params.direction === 'reverse' ? 'reverse' : 'forward',
  );
  const [result, setResult] =
    useState<TranslationResult<TranslationAttempt> | null>(null);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<TranslationError | null>(null);
  const [history, setHistory] = useState<Awaited<
    ReturnType<typeof translation.history>
  > | null>(null);
  const [historyPage, setHistoryPage] = useState(0);
  const [change, setChange] = useState<Change | null>(null);
  const [pendingExit, setPendingExit] = useState<NavigationAction | null>(null);
  const [busy, setBusy] = useState<'save' | 'submit' | undefined>();
  const [load, setLoad] = useState(0);
  const [historyRequest, setHistoryRequest] = useState(0);
  const [openRequest, setOpenRequest] = useState({
    revision: 0,
    repeat: params.repeatFromAttemptId !== undefined,
  });
  const pending = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      overlay.current?.dismiss();
    };
  }, []);

  useEffect(() => {
    let active = true;
    reader.read(materialId).then(value => {
      if (!active) return;
      if (value.kind === 'left') {
        const { code } = value.error;
        setDocumentError({
          code: code === 'archived' || code === 'storage' ? code : 'notFound',
        });
      } else if (!value.value.segments.some(item => item.id === segmentId)) {
        setDocumentError({ code: 'stale' });
      } else {
        setDocumentError(null);
        setDocument(value.value);
      }
    });
    return () => {
      active = false;
    };
  }, [reader, materialId, segmentId, load]);

  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    let active = true;
    translation.history(materialId, historyPage).then(value => {
      if (active) setHistory(value);
    });
    return () => {
      active = false;
    };
  }, [focused, materialId, translation, historyRequest, historyPage]);

  const version = document?.contentVersion;
  const segment = document?.segments.find(item => item.id === segmentId);
  useEffect(() => {
    if (version === undefined) return;
    let active = true;
    translation
      .open(
        { materialId, segmentId, contentVersion: version },
        direction,
        openRequest.repeat,
      )
      .then(value => {
        if (!active) return;
        setResult(value);
        setAnswer(value.kind === 'right' ? value.value.userAnswer : '');
      });
    return () => {
      active = false;
    };
  }, [translation, materialId, segmentId, version, openRequest, direction]);

  const attempt = result?.kind === 'right' ? result.value : null;
  const dirty = attempt?.status === 'draft' && answer !== attempt.userAnswer;
  usePreventRemove(
    !pendingExit && (dirty || busy !== undefined),
    ({ data }) => {
      if (!pending.current) setChange({ action: data.action });
    },
  );
  useEffect(() => {
    if (pendingExit) navigation.dispatch(pendingExit);
  }, [pendingExit, navigation]);

  function selectDirection(value: TranslationDirection) {
    if (value === direction) return;
    setResult(null);
    setError(null);
    setOpenRequest(current => ({ ...current, repeat: false }));
    setDirection(value);
  }

  function switchDirection(value: TranslationDirection) {
    if (pending.current || value === direction) return;
    if (dirty) setChange({ direction: value });
    else selectDirection(value);
  }

  function confirmDiscard() {
    if (!change) return;
    if ('direction' in change) selectDirection(change.direction);
    else setPendingExit(change.action);
    setChange(null);
  }

  function reopen(repeat = false) {
    setResult(null);
    setError(null);
    setOpenRequest(current => ({ revision: current.revision + 1, repeat }));
  }

  async function save(submit: boolean) {
    if (pending.current || !attempt || change) return;
    pending.current = true;
    setError(null);
    setBusy(submit ? 'submit' : 'save');
    try {
      const saved = await translation.writeAttempt(attempt, answer, submit);
      if (!mounted.current) return;
      if (saved.kind === 'left') {
        setError(saved.error);
        return;
      }
      setResult(saved);
      setAnswer(saved.value.userAnswer);
      if (submit) {
        navigation.navigate('PracticeResult', { attemptId: saved.value.id });
      }
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(undefined);
    }
  }

  function addTranslation() {
    if (version === undefined || !segment) return;
    overlay.current = openEditor({
      location: { materialId, segmentId, contentVersion: version },
      source: segment.text,
      original: null,
      onSaved: () => reopen(),
    });
  }

  return {
    direction,
    result,
    answer,
    error,
    attempt,
    busy,
    change,
    documentError,
    history,
    dirty,
    position: document
      ? document.segments.findIndex(item => item.id === segmentId) + 1
      : 0,
    total: document?.segments.length ?? 0,
    switchDirection,
    confirmDiscard,
    addTranslation,
    save,
    stay: () => setChange(null),
    back: navigation.goBack,
    viewResult: (attemptId: string) =>
      navigation.navigate('PracticeResult', { attemptId }),
    restart: () => reopen(true),
    historyPage,
    changeHistoryPage(delta: -1 | 1) {
      setHistory(null);
      setHistoryPage(page => Math.max(0, page + delta));
    },
    retryHistory: () => setHistoryRequest(value => value + 1),
    retry: () => {
      setDocument(null);
      setDocumentError(null);
      reopen();
      setLoad(value => value + 1);
    },
    changeAnswer: (value: string) => {
      setAnswer(value);
      setError(null);
    },
  };
}
