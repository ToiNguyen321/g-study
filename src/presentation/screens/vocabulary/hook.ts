import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';

import type {
  VocabularyStatus,
  WordSummary,
} from '@/domain/entities/vocabulary/vocabulary';
import type { VocabularyResult } from '@/domain/repositories/vocabulary-repository';
import { useVocabularyEditorOverlay } from '@/presentation/components/vocabulary-editor/overlay';
import { useVocabulary } from '@/presentation/hooks/use-vocabulary';

export function useVocabularyViewModel() {
  const vocabulary = useVocabulary();
  const navigation = useNavigation();
  const showEditor = useVocabularyEditorOverlay();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<VocabularyStatus | undefined>();
  const [archived, setArchived] = useState(false);
  const [loaded, setLoaded] = useState<{
    query: string;
    status?: VocabularyStatus;
    archived: boolean;
    attempt: number;
    value: VocabularyResult<WordSummary[]>;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const editor = useRef<{ dismiss(): void } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      vocabulary.list({ query, status, archived }).then(value => {
        if (active) {
          setLoaded({ query, status, archived, attempt, value });
        }
      });
      return () => {
        active = false;
      };
    }, [vocabulary, query, status, archived, attempt]),
  );
  useFocusEffect(useCallback(() => () => editor.current?.dismiss(), []));

  function refresh() {
    setAttempt(value => value + 1);
  }

  return {
    query,
    status,
    archived,
    result:
      loaded?.query === query &&
      loaded.status === status &&
      loaded.archived === archived &&
      loaded.attempt === attempt
        ? loaded.value
        : null,
    refresh,
    setQuery,
    setStatus,
    setArchived,
    clearFilters() {
      setQuery('');
      setStatus(undefined);
    },
    add() {
      editor.current = showEditor({ kind: 'create' }, () => {
        setArchived(false);
        setQuery('');
        setStatus(undefined);
        refresh();
      });
    },
    open(vocabularyId: string) {
      navigation.navigate('WordDetail', { vocabularyId });
    },
    openReview() {
      navigation.navigate('Review');
    },
    openMistakes() {
      navigation.navigate('Mistakes');
    },
  };
}
