import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { useRef } from 'react';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

import type {
  DashboardError,
  DashboardResult,
  TodaySummary,
} from '@/domain/entities/dashboard/dashboard';
import { useMaterialEditorOverlay } from '@/presentation/components/material-editor/overlay';
import { useDashboard } from '@/presentation/hooks/use-dashboard';
import { useLibrary } from '@/presentation/hooks/use-library';

/** Loads the current dashboard and owns navigation and sample creation for Home. */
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
  const resultSource = useRef<typeof dashboard | null>(null);
  const [loading, setLoading] = useState(false);
  const [cached, setCached] = useState<{
    source: typeof dashboard;
    value: TodaySummary;
  } | null>(null);
  const refreshing = useRef(false);
  const retryCount = useRef(0);
  const readSource = useRef(dashboard);
  const { profile, languageProfile } = useLocalWorkspace();
  const [sampleBusy, setSampleBusy] = useState(false);
  const [sampleError, setSampleError] = useState(false);
  const samplePending = useRef(false);
  const sampleRequest = useRef(0);
  useEffect(() => {
    if (!focused) {
      sampleRequest.current += 1;
      setSampleBusy(false);
    }
    return () => {
      sampleRequest.current += 1;
    };
  }, [focused, profile.id, languageProfile.id]);
  const openSample = async () => {
    if (samplePending.current) return;
    samplePending.current = true;
    const request = sampleRequest.current;
    setSampleBusy(true);
    setSampleError(false);
    try {
      const next = await localApp.openSample({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      });
      if (request !== sampleRequest.current) return;
      if (next.kind === 'left') setSampleError(true);
      else
        navigation.navigate('Reader', {
          materialId: next.value,
          sampleHint: true,
        });
    } catch {
      // A rejected native/storage boundary gets the same safe, retryable sample error.
      if (request === sampleRequest.current) setSampleError(true);
    } finally {
      samplePending.current = false;
      if (request === sampleRequest.current) setSampleBusy(false);
    }
  };

  useEffect(() => {
    if (!focused) return;
    let active = true;
    if (readSource.current !== dashboard) {
      retryCount.current = 0;
      readSource.current = dashboard;
    }
    refreshing.current = true;
    setLoading(true);
    dashboard
      .today()
      .catch(cause => ({
        kind: 'left' as const,
        error: { code: 'storage' as const, cause },
      }))
      .then(next => {
        if (active) {
          resultSource.current = dashboard;
          setResult(next);
          if (next.kind === 'right') {
            setCached({ source: dashboard, value: next.value });
            retryCount.current = 0;
          }
        }
      })
      .finally(() => {
        if (active) {
          refreshing.current = false;
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [focused, dashboard, attempt]);

  const currentResult = resultSource.current === dashboard ? result : null;
  const summary =
    currentResult?.kind === 'right'
      ? currentResult.value
      : cached?.source === dashboard
      ? cached.value
      : null;
  const error: DashboardError | null =
    currentResult?.kind === 'left' ? currentResult.error : null;
  const openPractice = () =>
    navigation.navigate('Tabs', { screen: 'Practice' });

  return {
    loading,
    canRetry: !loading && retryCount.current < 3,
    retryExhausted: !loading && retryCount.current >= 3,
    summary,
    error,
    sampleBusy,
    sampleError,
    openSample,
    openImport: () => navigation.navigate('VocabularyImport'),
    openPractice,
    refresh: () => {
      if (refreshing.current || retryCount.current >= 3) return;
      refreshing.current = true;
      retryCount.current++;
      setAttempt(value => value + 1);
    },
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
        openPractice();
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
        openPractice();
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
        openPractice();
      }
    },
    openReview: () => navigation.navigate('Review'),
    openAttempt: (attemptId: string) =>
      navigation.navigate('PracticeResult', { attemptId }),
  };
}
