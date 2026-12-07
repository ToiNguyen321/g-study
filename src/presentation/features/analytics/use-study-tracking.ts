import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { studyActivity } from '@/di/study-activity';
import type { StudyActivity } from '@/domain/analytics/analytics';

/** Root lifecycle owns checkpoint cadence and scope fences. It never infers activity from a mounted screen. */
export function useStudyTrackingLifecycle() {
  const { profile, languageProfile } = useLocalWorkspace();
  useEffect(() => {
    studyActivity.setScope({
      ownerId: profile.id,
      languageProfileId: languageProfile.id,
    });
    studyActivity.foreground(AppState.currentState === 'active');
    const sub = AppState.addEventListener('change', state =>
      studyActivity.foreground(state === 'active'),
    );
    const timer = setInterval(() => studyActivity.checkpoint(), 30_000);
    return () => {
      sub.remove();
      clearInterval(timer);
      studyActivity.setScope(null);
    };
  }, [profile.id, languageProfile.id]);
}
/** Exposes interaction/playback signals for a focused study surface. Blur ends its contribution immediately. */
export function useStudyInteraction(
  activity: StudyActivity,
  materialId?: string,
  contentVersion?: number,
  attemptId?: string,
) {
  const focused = useIsFocused();
  const instance = useRef(Math.random().toString(36).slice(2)).current;
  const source = `${instance}:${activity}:${materialId ?? ''}:${
    contentVersion ?? ''
  }:${attemptId ?? ''}`;
  useEffect(() => () => studyActivity.stop(source), [source]);
  useEffect(() => {
    if (!focused) studyActivity.stop(source);
  }, [focused, source]);
  const touch = useCallback(() => {
    if (focused)
      studyActivity.touch(
        source,
        activity,
        materialId ?? null,
        false,
        contentVersion ?? null,
        attemptId ?? null,
      );
  }, [focused, source, activity, materialId, contentVersion, attemptId]);
  const playback = useCallback(
    (playing: boolean) => {
      if (focused && playing)
        studyActivity.touch(
          source,
          activity,
          materialId ?? null,
          true,
          contentVersion ?? null,
          attemptId ?? null,
        );
      else studyActivity.stop(source);
    },
    [focused, source, activity, materialId, contentVersion, attemptId],
  );
  const stop = useCallback(() => studyActivity.stop(source), [source]);
  return useMemo(() => ({ touch, playback, stop }), [touch, playback, stop]);
}
