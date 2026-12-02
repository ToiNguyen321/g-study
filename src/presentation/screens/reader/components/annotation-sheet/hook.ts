import { useEffect, useMemo, useRef, useState } from 'react';

import type {
  Annotation,
  ReaderLocation,
  ReaderSegment,
  ReaderSelection,
} from '@/domain/entities/reader/reader';
import type {
  ReaderError,
  ReaderResult,
} from '@/domain/repositories/reader-repository';
import type { ReaderService } from '@/domain/use-cases/reader/reader';
import { readerWords } from '@/domain/use-cases/reader/selection';

export type AnnotationSheetProps = {
  location: ReaderLocation;
  segment: ReaderSegment;
  original?: Annotation;
  reader: ReaderService;
  dismiss: () => void;
  registerClose: (close: () => void) => void;
  onSaveVocabulary: (selection: ReaderSelection) => void;
  onMutation: (result: ReaderResult<Annotation | null>) => void;
};

export function useAnnotationSheet({
  location,
  segment,
  original,
  reader,
  dismiss,
  registerClose,
  onMutation,
  onSaveVocabulary,
}: AnnotationSheetProps) {
  const whole = { start: 0, end: segment.text.length, text: segment.text };
  const [selection, setSelection] = useState<ReaderSelection>(
    original ?? whole,
  );
  const [anchor, setAnchor] = useState<ReaderSelection | null>(null);
  const [note, setNote] = useState(original?.note ?? '');
  const [confirm, setConfirm] = useState<
    'delete' | 'discard' | 'vocabulary' | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ReaderError | null>(null);
  const pending = useRef(false);
  const words = useMemo(
    () => (original ? [] : readerWords(segment.text)),
    [original, segment.text],
  );

  useEffect(() => {
    registerClose(() => {
      if (pending.current) {
        return;
      }
      if (note === (original?.note ?? '')) {
        dismiss();
      } else {
        setConfirm('discard');
      }
    });
  }, [dismiss, note, original, registerClose]);

  function chooseWord(word: ReaderSelection) {
    setError(null);
    if (anchor === null || anchor.start === word.start) {
      setAnchor(word);
      setSelection(word);
    } else {
      const start = Math.min(anchor.start, word.start);
      const end = Math.max(anchor.end, word.end);
      setSelection({ start, end, text: segment.text.slice(start, end) });
      setAnchor(null);
    }
  }

  async function mutate(action: 'note' | 'highlight' | 'delete') {
    if (pending.current) {
      return;
    }
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      let result: ReaderResult<Annotation | null>;
      if (action === 'delete' && original) {
        const deleted = await reader.deleteAnnotation(original);
        result =
          deleted.kind === 'left' ? deleted : { kind: 'right', value: null };
      } else if (original) {
        result = await reader.updateAnnotation(original, note);
      } else {
        const kind = action === 'highlight' ? 'highlight' : 'note';
        result = await reader.addAnnotation({
          ...location,
          ...selection,
          kind,
          note,
        });
      }
      onMutation(result);
      if (result.kind === 'right') {
        dismiss();
      } else {
        setError(result.error);
      }
    } finally {
      pending.current = false;
      setSaving(false);
      setConfirm(null);
    }
  }

  return {
    words,
    note,
    setNote,
    selection,
    chooseWord,
    resetSelection() {
      setSelection(whole);
      setAnchor(null);
      setError(null);
    },
    confirm,
    setConfirm,
    openVocabulary() {
      if (note.trim().length > 0) {
        setConfirm('vocabulary');
      } else {
        onSaveVocabulary(selection);
      }
    },
    discardAndOpenVocabulary() {
      onSaveVocabulary(selection);
    },
    saving,
    error,
    mutate,
  };
}
