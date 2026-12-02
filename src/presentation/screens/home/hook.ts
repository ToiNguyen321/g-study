import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';

import type {
  DashboardError,
  DashboardResult,
  TodaySummary,
} from '@/domain/entities/dashboard/dashboard';
import { useMaterialEditorOverlay } from '@/presentation/components/material-editor/overlay';
import { useDashboard } from '@/presentation/hooks/use-dashboard';
import { useLibrary } from '@/presentation/hooks/use-library';

export function useHomeViewModel() {
  const dashboard = useDashboard();
  const library = useLibrary();
  const focused = useIsFocused();
  const navigation = useNavigation();
  const showEditor = useMaterialEditorOverlay();
  const [result, setResult] = useState<DashboardResult<TodaySummary> | null>(
    null,
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!focused) return;
    let active = true;
    dashboard.today().then(next => {
      if (active) setResult(next);
    });
    return () => {
      active = false;
    };
  }, [focused, dashboard, attempt]);

  const summary = result?.kind === 'right' ? result.value : null;
  const error: DashboardError | null =
    result?.kind === 'left' ? result.error : null;

  return {
    result,
    summary,
    error,
    refresh: () => setAttempt(value => value + 1),
    addFirstMaterial: () =>
      showEditor({
        library,
        original: null,
        onSaved: () => setAttempt(value => value + 1),
        onRead: materialId => navigation.navigate('Reader', { materialId }),
      }),
    resumeReading: () => {
      if (summary?.continueReading) {
        navigation.navigate('Reader', {
          materialId: summary.continueReading.materialId,
        });
      }
    },
    openTranslation: () => {
      const target = summary?.continueReading;
      if (target) {
        navigation.navigate('Translation', {
          materialId: target.materialId,
          segmentId: target.segmentId,
          direction: 'forward',
        });
      } else {
        navigation.navigate('Tabs', { screen: 'Practice' });
      }
    },
    openListening: () => {
      const target = summary?.continueReading;
      if (target) {
        navigation.navigate('Listening', {
          materialId: target.materialId,
          segmentId: target.segmentId,
          mode: 'listen',
        });
      } else {
        navigation.navigate('Tabs', { screen: 'Practice' });
      }
    },
    openSpeaking: () => {
      const target = summary?.continueReading;
      if (target) {
        navigation.navigate('Recording', {
          materialId: target.materialId,
          segmentId: target.segmentId,
        });
      } else {
        navigation.navigate('Tabs', { screen: 'Practice' });
      }
    },
    openReview: () => navigation.navigate('Review'),
    openAttempt: (attemptId: string) =>
      navigation.navigate('PracticeResult', { attemptId }),
  };
}
