import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';

import type {
  DictationResult,
  PracticeKind,
} from '@/domain/entities/dictation/dictation';
import { useDictation } from '@/presentation/hooks/use-dictation';

export function usePracticeResultRoute(attemptId: string) {
  const navigation = useNavigation();
  const dictation = useDictation();
  const [kind, setKind] = useState<DictationResult<PracticeKind> | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    dictation.practiceKind(attemptId).then(result => {
      if (active) setKind(result);
    });
    return () => {
      active = false;
    };
  }, [attemptId, dictation, attempt]);
  return {
    kind,
    back: navigation.goBack,
    retry: () => {
      setKind(null);
      setAttempt(value => value + 1);
    },
  };
}
