import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAnalytics } from './use-analytics';

type GoalState = {
  repository: ReturnType<typeof useAnalytics>;
  revision: number;
  minutes?: number | null;
  loading: boolean;
  failed: boolean;
};

/** Loads the saved goal for the active profile and refreshes when returning to Settings. */
export function useStudyGoalPreference() {
  const repository = useAnalytics();
  const [state, setState] = useState<GoalState>();
  const [revision, setRevision] = useState(0);
  const current = state?.repository === repository ? state : undefined;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setState(previous => ({
        repository,
        revision,
        minutes:
          previous?.repository === repository ? previous.minutes : undefined,
        loading: true,
        failed: false,
      }));
      repository.preferences().then(
        result => {
          if (active)
            setState({
              repository,
              revision,
              minutes: result.dailyMinutes,
              loading: false,
              failed: false,
            });
        },
        () => {
          if (active)
            setState(previous => ({
              repository,
              revision,
              minutes:
                previous?.repository === repository
                  ? previous.minutes
                  : undefined,
              loading: false,
              failed: true,
            }));
        },
      );
      return () => {
        active = false;
      };
    }, [repository, revision]),
  );

  return {
    minutes: current?.minutes,
    loading: current?.revision !== revision || current.loading,
    failed: current?.revision === revision && current.failed,
    retry: () => setRevision(revision + 1),
    async save(minutes: number | null) {
      await repository.setGoal(minutes);
      setState({
        repository,
        revision,
        minutes,
        loading: false,
        failed: false,
      });
    },
  };
}
