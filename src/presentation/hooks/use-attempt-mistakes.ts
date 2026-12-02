import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';

import type { MistakeError } from '@/domain/entities/mistake/mistake';
import { useMistakes } from '@/presentation/hooks/use-mistakes';

function itemKey(assessmentId: string, errorIndex: number) {
  return `${assessmentId}:${errorIndex}`;
}

/** Tracks saved-mistake status and idempotent capture for an attempt's assessments. */
export function useAttemptMistakes(attemptId: string) {
  const mistakes = useMistakes();
  const focused = useIsFocused();
  const [savedKeys, setSavedKeys] = useState<Set<string>>(() => new Set());
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<MistakeError | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!focused || !attemptId) return;
    let active = true;
    mistakes.savedForAttempt(attemptId).then(result => {
      if (!active || result.kind === 'left') return;
      setSavedKeys(
        new Set(
          result.value.map(item => itemKey(item.assessmentId, item.errorIndex)),
        ),
      );
    });
    return () => {
      active = false;
    };
  }, [attemptId, focused, mistakes]);

  async function save(assessmentId: string, errorIndex: number) {
    const key = itemKey(assessmentId, errorIndex);
    if (inFlight.current || savedKeys.has(key)) return;
    inFlight.current = true;
    setSavingKey(key);
    setSaveError(null);
    try {
      const result = await mistakes.saveFromAssessment(
        assessmentId,
        errorIndex,
      );
      if (result.kind === 'left') {
        setSaveError(result.error);
      } else {
        setSavedKeys(current => new Set(current).add(key));
      }
    } finally {
      inFlight.current = false;
      setSavingKey(null);
    }
  }

  return {
    isSaved: (assessmentId: string, errorIndex: number) =>
      savedKeys.has(itemKey(assessmentId, errorIndex)),
    isSaving: (assessmentId: string, errorIndex: number) =>
      savingKey === itemKey(assessmentId, errorIndex),
    saving: savingKey !== null,
    saveError,
    save,
  };
}
