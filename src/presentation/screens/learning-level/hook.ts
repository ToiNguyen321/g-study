import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { LevelPreference, LearningLevel } from '@/domain/learning/content';
import { useLearning } from '@/presentation/features/learning/use-learning';

/** Self-selection is available without a test, network, model or catalog. */
export function useLearningLevel() {
  const { placement } = useLearning();
  const navigation = useNavigation();
  const [preference, setPreference] = useState<LevelPreference | null>(null);
  const [selected, select] = useState<LearningLevel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef(false);
  const generation = useRef(0);
  useFocusEffect(
    useCallback(() => {
      const token = ++generation.current;
      setError(false);
      placement
        .level()
        .then(p => {
          if (token === generation.current) {
            setPreference(p);
            select(p?.level ?? null);
          }
        })
        .catch(() => {
          if (token === generation.current) setError(true);
        });
      return () => {
        generation.current++;
      };
    }, [placement]),
  );
  async function save() {
    if (!selected || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    const token = generation.current;
    try {
      await placement.selectLevel(selected);
      if (token === generation.current) navigation.goBack();
    } catch {
      if (token === generation.current) setError(true);
    } finally {
      pending.current = false;
      if (token === generation.current) setBusy(false);
    }
  }
  return {
    preference,
    selected,
    select,
    busy,
    error,
    save,
    back: navigation.goBack,
    test: () => navigation.navigate('Placement'),
  };
}
