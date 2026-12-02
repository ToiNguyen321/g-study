import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';

import type {
  Mistake,
  MistakeError,
  MistakeResult,
} from '@/domain/entities/mistake/mistake';
import { useMistakes } from '@/presentation/hooks/use-mistakes';

export function useMistakeDetailViewModel(mistakeId: string) {
  const mistakes = useMistakes();
  const navigation = useNavigation();
  const focused = useIsFocused();
  const [result, setResult] = useState<MistakeResult<Mistake> | null>(null);
  const [saving, setSaving] = useState(false);
  const [mutationError, setMutationError] = useState<MistakeError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const pending = useRef(false);

  useEffect(() => {
    if (!focused) return;
    let active = true;
    setMutationError(null);
    mistakes.get(mistakeId).then(value => {
      if (active) setResult(value);
    });
    return () => {
      active = false;
    };
  }, [focused, mistakes, mistakeId, attempt]);

  const mistake = result?.kind === 'right' ? result.value : null;

  async function toggleStatus() {
    if (pending.current || !mistake) return;
    pending.current = true;
    setSaving(true);
    setMutationError(null);
    const nextStatus = mistake.status === 'open' ? 'resolved' : 'open';
    try {
      const updated = await mistakes.setStatus({
        id: mistake.id,
        revision: mistake.revision,
        status: nextStatus,
      });
      if (updated.kind === 'left') {
        setMutationError(updated.error);
      } else {
        setResult(updated);
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function retryPractice() {
    if (!mistake || !mistake.canRetry || !mistake.segmentId) return;
    if (mistake.practiceType === 'translation') {
      navigation.navigate('Translation', {
        materialId: mistake.materialId,
        segmentId: mistake.segmentId,
        direction: mistake.sourceDirection ?? 'forward',
      });
    } else if (mistake.practiceType === 'dictation') {
      navigation.navigate('Listening', {
        materialId: mistake.materialId,
        segmentId: mistake.segmentId,
        mode: 'dictation',
      });
    } else {
      navigation.navigate('Recording', {
        materialId: mistake.materialId,
        segmentId: mistake.segmentId,
      });
    }
  }

  return {
    result,
    mistake,
    saving,
    mutationError,
    toggleStatus,
    retryPractice,
    viewAttempt() {
      if (mistake) {
        navigation.navigate('PracticeResult', { attemptId: mistake.attemptId });
      }
    },
    reload() {
      setResult(null);
      setAttempt(value => value + 1);
    },
    goBack: navigation.goBack,
  };
}
