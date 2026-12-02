import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';

import type { AssessmentIssue } from '@/domain/entities/ai/ai';
import type {
  Mistake,
  MistakePracticeType,
  MistakeResult,
  MistakeStatus,
} from '@/domain/entities/mistake/mistake';
import { useMistakes } from '@/presentation/hooks/use-mistakes';

export function useMistakesViewModel() {
  const mistakes = useMistakes();
  const navigation = useNavigation();
  const [status, setStatus] = useState<MistakeStatus>('open');
  const [type, setType] = useState<AssessmentIssue['type'] | undefined>();
  const [practiceType, setPracticeType] = useState<
    MistakePracticeType | undefined
  >();
  const [loaded, setLoaded] = useState<{
    status: MistakeStatus;
    type?: AssessmentIssue['type'];
    practiceType?: MistakePracticeType;
    attempt: number;
    value: MistakeResult<Mistake[]>;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const activeOverlay = useRef<{ dismiss(): void } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      mistakes.list({ status, type, practiceType }).then(value => {
        if (active) {
          setLoaded({ status, type, practiceType, attempt, value });
        }
      });
      return () => {
        active = false;
      };
    }, [mistakes, status, type, practiceType, attempt]),
  );
  useFocusEffect(useCallback(() => () => activeOverlay.current?.dismiss(), []));

  return {
    status,
    type,
    practiceType,
    result:
      loaded?.status === status &&
      loaded.type === type &&
      loaded.practiceType === practiceType &&
      loaded.attempt === attempt
        ? loaded.value
        : null,
    setStatus,
    setType,
    setPracticeType,
    clearFilters() {
      setType(undefined);
      setPracticeType(undefined);
    },
    refresh() {
      setAttempt(value => value + 1);
    },
    open(mistakeId: string) {
      navigation.navigate('MistakeDetail', { mistakeId });
    },
    goBack: navigation.goBack,
    trackOverlay(overlay: { dismiss(): void }) {
      activeOverlay.current = overlay;
    },
  };
}
