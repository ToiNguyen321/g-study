import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';

import type {
  DashboardResult,
  ProgressSummary,
} from '@/domain/entities/dashboard/dashboard';
import { useDashboard } from '@/presentation/hooks/use-dashboard';

export function useProgressViewModel() {
  const dashboard = useDashboard();
  const focused = useIsFocused();
  const navigation = useNavigation();
  const [result, setResult] = useState<DashboardResult<ProgressSummary> | null>(
    null,
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!focused) return;
    let active = true;
    dashboard.progress().then(next => {
      if (active) setResult(next);
    });
    return () => {
      active = false;
    };
  }, [focused, dashboard, attempt]);

  return {
    result,
    summary: result?.kind === 'right' ? result.value : null,
    error: result?.kind === 'left' ? result.error : null,
    refresh: () => setAttempt(value => value + 1),
    openAttempt: (attemptId: string) =>
      navigation.navigate('PracticeResult', { attemptId }),
    openMistakes: () => navigation.navigate('Mistakes'),
  };
}
