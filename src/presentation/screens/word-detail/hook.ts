import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';

import type {
  VocabularyDetail,
  VocabularyOccurrence,
  VocabularySense,
  VocabularyStatus,
} from '@/domain/entities/vocabulary/vocabulary';
import type {
  VocabularyError,
  VocabularyResult,
} from '@/domain/repositories/vocabulary-repository';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { useVocabularyEditorOverlay } from '@/presentation/components/vocabulary-editor/overlay';
import { useVocabulary } from '@/presentation/hooks/use-vocabulary';
import { useStudy } from '@/presentation/hooks/use-review';
import type { WordReviewSchedule } from '@/domain/entities/review/study';
import type {
  ReviewDirection,
  ReviewError,
} from '@/domain/entities/review/review';

export function useWordDetailViewModel(id: string) {
  const vocabulary = useVocabulary();
  const study = useStudy();
  const navigation = useNavigation();
  const showEditor = useVocabularyEditorOverlay();
  const { showPopup } = useOverlays();
  const [loaded, setLoaded] = useState<{
    value: VocabularyResult<VocabularyDetail>;
    attempt: number;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<VocabularyError | null>(null);
  const [saving, setSaving] = useState(false);
  const [reviewSchedule, setReviewSchedule] = useState<WordReviewSchedule[]>(
    [],
  );
  const [reviewError, setReviewError] = useState<ReviewError | null>(null);
  const pending = useRef(false);
  const overlay = useRef<{ dismiss(): void } | null>(null);
  const result = loaded?.value ?? null;
  const word = result?.kind === 'right' ? result.value : null;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      vocabulary.get(id).then(value => {
        if (active) {
          setLoaded({ value, attempt });
        }
      });
      study.wordSchedule(id).then(value => {
        if (!active) return;
        if (value.kind === 'right') {
          setReviewSchedule(value.value);
          setReviewError(null);
        } else setReviewError(value.error);
      });
      return () => {
        active = false;
      };
    }, [vocabulary, study, id, attempt]),
  );
  useFocusEffect(useCallback(() => () => overlay.current?.dismiss(), []));

  function reload() {
    setAttempt(value => value + 1);
  }

  async function mutate(action: () => Promise<VocabularyResult<void>>) {
    if (pending.current) {
      return;
    }
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      const saved = await action();
      if (saved.kind === 'left') {
        setError(saved.error);
      }
      reload();
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return {
    word,
    result,
    error,
    saving: saving || (loaded !== null && loaded.attempt !== attempt),
    reload,
    goBack: navigation.goBack,
    reviewSchedule,
    reviewError,
    reviewSense: (senseId: string) =>
      navigation.navigate('Review', { vocabularyId: id, senseId }),
    async toggleReviewSuspension(direction: ReviewDirection) {
      const card = reviewSchedule.find(item => item.direction === direction);
      if (!card || pending.current) return;
      pending.current = true;
      setSaving(true);
      try {
        const updated = await study.suspendWord(id, direction, card.active > 0);
        if (updated.kind === 'left') setReviewError(updated.error);
        else reload();
      } finally {
        pending.current = false;
        setSaving(false);
      }
    },
    openOfflineModels: () =>
      navigation.navigate('OfflineVoice', { section: 'models' }),
    editWord() {
      if (word && !word.archived) {
        overlay.current = showEditor({ kind: 'word', original: word }, reload);
      }
    },
    editSense(original?: VocabularySense) {
      if (word && !word.archived) {
        overlay.current = showEditor(
          { kind: 'sense', wordId: word.id, term: word.surfaceForm, original },
          reload,
        );
      }
    },
    setStatus(status: VocabularyStatus) {
      if (word && word.status !== status) {
        return mutate(() => vocabulary.setStatus(word, status));
      }
    },
    toggleArchive() {
      if (word) {
        return mutate(() => vocabulary.setArchived(word, !word.archived));
      }
    },
    openSource(occurrence: VocabularyOccurrence) {
      if (occurrence.currentSource) {
        navigation.navigate('Reader', {
          materialId: occurrence.materialId,
          source: {
            segmentId: occurrence.segmentId,
            contentVersion: occurrence.contentVersion,
          },
        });
      }
    },
    showPopup,
  };
}
