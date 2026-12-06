import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';

import type { ReviewDecksSummary } from '@/domain/entities/review/review';
import type {
  VocabularyStatus,
  WordSummary,
} from '@/domain/entities/vocabulary/vocabulary';
import type { VocabularyResult } from '@/domain/repositories/vocabulary-repository';
import { useVocabularyEditorOverlay } from '@/presentation/components/vocabulary-editor/overlay';
import { useReview } from '@/presentation/hooks/use-review';
import { useVocabulary } from '@/presentation/hooks/use-vocabulary';

const emptyDecks: ReviewDecksSummary = {
  all: { dueCount: 0, totalCount: 0 },
  materials: [],
  topics: [],
};

export function useVocabularyViewModel() {
  const vocabulary = useVocabulary();
  const review = useReview();
  const navigation = useNavigation();
  const showEditor = useVocabularyEditorOverlay();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<VocabularyStatus | undefined>();
  const [archived, setArchived] = useState(false);
  const [materialId, setMaterialId] = useState<string | undefined>();
  const [decks, setDecks] = useState<ReviewDecksSummary>(emptyDecks);
  const [loaded, setLoaded] = useState<{
    query: string;
    status?: VocabularyStatus;
    archived: boolean;
    materialId?: string;
    attempt: number;
    value: VocabularyResult<WordSummary[]>;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const editor = useRef<{ dismiss(): void } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      vocabulary.list({ query, status, archived, materialId }).then(value => {
        if (active) {
          setLoaded({ query, status, archived, materialId, attempt, value });
        }
      });
      return () => {
        active = false;
      };
    }, [vocabulary, query, status, archived, materialId, attempt]),
  );
  const refreshDecks = useCallback(() => {
    let active = true;
    review.decks().then(result => {
      if (active && result.kind === 'right') {
        setDecks(result.value);
      }
    });
    return () => {
      active = false;
    };
  }, [review]);
  useFocusEffect(refreshDecks);
  useFocusEffect(useCallback(() => () => editor.current?.dismiss(), []));

  function refresh() {
    setAttempt(value => value + 1);
  }

  return {
    openDictionary: () => navigation.navigate('OfflineDictionary'),
    openImport: () => navigation.navigate('VocabularyImport'),
    openDecks: () => navigation.navigate('VocabularyDecks'),
    query,
    status,
    archived,
    materialId,
    decks,
    materials: decks.materials,
    result:
      loaded?.query === query &&
      loaded.status === status &&
      loaded.archived === archived &&
      loaded.materialId === materialId &&
      loaded.attempt === attempt
        ? loaded.value
        : null,
    refresh,
    setQuery,
    setStatus,
    setArchived,
    setMaterialId,
    clearFilters() {
      setQuery('');
      setStatus(undefined);
      setMaterialId(undefined);
    },
    add() {
      editor.current = showEditor({ kind: 'create' }, () => {
        setArchived(false);
        setQuery('');
        setStatus(undefined);
        refresh();
        refreshDecks();
      });
    },
    open(vocabularyId: string) {
      navigation.navigate('WordDetail', { vocabularyId });
    },
    openReview() {
      navigation.navigate('Review', materialId ? { materialId } : undefined);
    },
    openMistakes() {
      navigation.navigate('Mistakes');
    },
  };
}
