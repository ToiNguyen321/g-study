import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import type { ReaderDocument } from '@/domain/entities/reader/reader';
import type { TranslationResultSnapshot } from '@/domain/entities/translation/translation';
import type {
  TranslationError,
  TranslationResult,
} from '@/domain/repositories/translation-repository';
import { useReader } from '@/presentation/hooks/use-reader';
import { useTranslation } from '@/presentation/hooks/use-translation';

export function usePracticeResultViewModel(attemptId: string) {
  const navigation = useNavigation();
  const { languageProfile } = useLocalWorkspace();
  const translation = useTranslation();
  const reader = useReader();
  const [result, setResult] =
    useState<TranslationResult<TranslationResultSnapshot> | null>(null);
  const [document, setDocument] = useState<ReaderDocument | null>(null);
  const [error, setError] = useState<TranslationError | null>(null);
  const [request, setRequest] = useState(0);
  const [grading, setGrading] = useState(false);
  const activeGrade = useRef<AbortController | null>(null);

  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    let active = true;
    setGrading(false);
    setError(null);
    translation.readResult(attemptId).then(async value => {
      if (!active) return;
      setResult(value);
      if (value.kind === 'right') {
        const current = await reader.read(value.value.attempt.materialId);
        if (active)
          setDocument(current.kind === 'right' ? current.value : null);
      }
    });
    return () => {
      active = false;
      activeGrade.current?.abort();
      activeGrade.current = null;
    };
  }, [focused, attemptId, request, reader, translation]);

  async function grade() {
    if (activeGrade.current || result?.kind !== 'right') return;
    const controller = new AbortController();
    activeGrade.current = controller;
    setError(null);
    setGrading(true);
    try {
      const assessed = await translation.grade(attemptId, {
        signal: controller.signal,
        discloseExternalProcessing: true,
      });
      if (controller.signal.aborted) return;
      if (assessed.kind === 'left') {
        setError(assessed.error);
      } else {
        const refreshed = await translation.readResult(attemptId);
        if (controller.signal.aborted) return;
        if (refreshed.kind === 'left') setError(refreshed.error);
        else setResult(refreshed);
      }
    } catch {
      if (!controller.signal.aborted)
        setError({ code: 'ai', reason: 'unavailable' });
    } finally {
      if (activeGrade.current === controller) {
        activeGrade.current = null;
        setGrading(false);
      }
    }
  }

  const attempt = result?.kind === 'right' ? result.value.attempt : null;
  const direction =
    attempt?.sourceLanguage === languageProfile.explanationLanguage
      ? 'reverse'
      : 'forward';
  const position =
    attempt &&
    document?.id === attempt.materialId &&
    document.contentVersion === attempt.contentVersion
      ? document.segments.findIndex(item => item.id === attempt.segmentId)
      : -1;
  const next = position >= 0 ? document?.segments[position + 1] : undefined;

  function openPractice(segmentId: string, repeat: boolean) {
    if (!attempt || position < 0) return;
    navigation.navigate(
      'Translation',
      {
        materialId: attempt.materialId,
        segmentId,
        direction,
        repeatFromAttemptId: repeat ? attempt.id : undefined,
      },
      { pop: true },
    );
  }

  return {
    result,
    error,
    grading,
    grade,
    direction,
    next,
    canRepeat: position >= 0,
    repeat: () => {
      if (attempt) openPractice(attempt.segmentId, true);
    },
    goNext: () => {
      if (next) openPractice(next.id, false);
    },
    retry: () => {
      setResult(null);
      setRequest(value => value + 1);
    },
    back: navigation.goBack,
  };
}
