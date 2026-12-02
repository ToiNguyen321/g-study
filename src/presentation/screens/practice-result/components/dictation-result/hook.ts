import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';

import type {
  DictationResult,
  DictationSnapshot,
} from '@/domain/entities/dictation/dictation';
import type { ReaderDocument } from '@/domain/entities/reader/reader';
import { useDictation } from '@/presentation/hooks/use-dictation';
import { useReader } from '@/presentation/hooks/use-reader';

export function useDictationResult(attemptId: string) {
  const navigation = useNavigation();
  const dictation = useDictation();
  const reader = useReader();
  const [snapshot, setSnapshot] =
    useState<DictationResult<DictationSnapshot> | null>(null);
  const [document, setDocument] = useState<ReaderDocument | null>(null);
  const [request, setRequest] = useState(0);
  const [showAudio, setShowAudio] = useState(false);
  const [editPage, setEditPage] = useState(0);

  useEffect(() => {
    let active = true;
    dictation.readResult(attemptId).then(async result => {
      if (!active) return;
      setSnapshot(result);
      if (result.kind === 'right') {
        const current = await reader.read(result.value.attempt.materialId);
        if (active)
          setDocument(current.kind === 'right' ? current.value : null);
      }
    });
    return () => {
      active = false;
    };
  }, [attemptId, request, reader, dictation]);

  const attempt = snapshot?.kind === 'right' ? snapshot.value.attempt : null;
  const index =
    document &&
    attempt &&
    document.id === attempt.materialId &&
    document.contentVersion === attempt.contentVersion
      ? document.segments.findIndex(segment => segment.id === attempt.segmentId)
      : -1;
  const next = index < 0 ? undefined : document?.segments[index + 1];

  function open(segmentId: string, repeat: boolean) {
    if (!attempt || index < 0) return;
    navigation.navigate(
      'Listening',
      {
        materialId: attempt.materialId,
        segmentId,
        mode: 'dictation',
        repeatFromAttemptId: repeat ? attempt.id : undefined,
      },
      { pop: true },
    );
  }

  const edits =
    snapshot?.kind === 'right' ? snapshot.value.assessment.edits : [];
  const pageSize = 20;
  const pageStart = editPage * pageSize;

  return {
    snapshot,
    showAudio,
    edits: edits.slice(pageStart, pageStart + pageSize),
    editOffset: pageStart,
    canPreviousEdits: editPage > 0,
    canNextEdits: pageStart + pageSize < edits.length,
    pageEdits: (delta: -1 | 1) =>
      setEditPage(page => Math.max(0, page + delta)),
    next,
    canRepeat: index >= 0,
    back: navigation.goBack,
    toggleAudio: () => setShowAudio(value => !value),
    repeat: () => {
      if (attempt) open(attempt.segmentId, true);
    },
    goNext: () => {
      if (next) open(next.id, false);
    },
    retry: () => {
      setSnapshot(null);
      setRequest(value => value + 1);
    },
  };
}
