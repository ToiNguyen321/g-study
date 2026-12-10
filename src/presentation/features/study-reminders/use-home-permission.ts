import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { ParamListBase } from '@react-navigation/native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { studyReminders } from '@/di/study-reminders';
import { OverlayBlockingContext } from '@/presentation/components/overlay-host/hook';

/** True only after the root navigator's onReady, never inferred from Home mounting. */
export const ReminderNavigationReady = createContext(false);
/** Home-only permission entry. Native transition completion and layout frames gate visibility; no fixed delay. */
export function useHomeReminderPermission(loaded: boolean) {
  const focused = useIsFocused(),
    navigation = useNavigation();
  const ready = useContext(ReminderNavigationReady);
  const blocked = useContext(OverlayBlockingContext);
  const { profile, languageProfile, settings } = useLocalWorkspace();
  const [foreground, setForeground] = useState(
    AppState.currentState === 'active',
  );
  const [stable, setStable] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  useEffect(() => {
    const stack =
      navigation.getParent<NativeStackNavigationProp<ParamListBase>>();
    if (!stack) return;
    const start = stack.addListener('transitionStart', () => {
      setTransitioning(true);
      setStable(false);
    });
    const end = stack.addListener('transitionEnd', () =>
      setTransitioning(false),
    );
    return () => {
      start();
      end();
    };
  }, [navigation]);
  const eligible =
    focused &&
    ready &&
    loaded &&
    foreground &&
    settings.onboardingCompleted &&
    !blocked &&
    !transitioning &&
    stable;
  const latest = useRef(false);
  latest.current = eligible;
  useEffect(() => {
    const sub = AppState.addEventListener('change', phase =>
      setForeground(phase === 'active'),
    );
    return () => sub.remove();
  }, []);
  useEffect(() => {
    setStable(false);
    if (
      !focused ||
      !loaded ||
      !ready ||
      blocked ||
      !foreground ||
      transitioning
    )
      return;
    let active = true,
      next: number | undefined;
    const frame = requestAnimationFrame(() => {
      next = requestAnimationFrame(() => {
        if (active) setStable(true);
      });
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      if (next !== undefined) cancelAnimationFrame(next);
    };
  }, [focused, loaded, ready, blocked, foreground, transitioning]);

  useEffect(() => {
    if (!eligible) return;
    let active = true;
    studyReminders
      .autoRequest(
        { ownerId: profile.id, languageProfileId: languageProfile.id },
        settings.uiLocale,
        () =>
          active &&
          latest.current &&
          navigation.isFocused() &&
          AppState.currentState === 'active',
      )
      .catch(() => {
        // A failed permission/scheduler boundary remains visible and retryable in reminder Settings.
      });
    return () => {
      active = false;
    };
  }, [eligible, profile.id, languageProfile.id, settings.uiLocale, navigation]);
}
