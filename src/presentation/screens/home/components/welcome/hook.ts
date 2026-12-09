import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

/** Local clock only: refresh on focus/foreground and each minute while Home is active. No timer survives blur/background. */
export function useWelcome() {
  const [now, setNow] = useState(() => new Date());
  const hour = now.getHours();
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clear = () => clearTimeout(timer);
    const update = () => {
      clear();
      if (!alive || AppState.currentState !== 'active') return;
      const currentTime = new Date();
      setNow(currentTime);
      timer = setTimeout(update, 60000 - (+currentTime % 60000));
    };
    update();
    const listener = AppState.addEventListener('change', update);
    return () => {
      // A queued native AppState callback may arrive after blur/reset removed this listener.
      // It must not recreate a timer in the retired learner tree.
      alive = false;
      clear();
      listener.remove();
    };
  }, [focused]);
  const greeting =
    hour >= 5 && hour < 12
      ? 'home.welcome.morning'
      : hour >= 12 && hour < 18
      ? 'home.welcome.afternoon'
      : hour >= 18 && hour < 22
      ? 'home.welcome.evening'
      : 'home.welcome.night';
  return {
    greeting,
    date: new Intl.DateTimeFormat('vi-VN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(now),
  } as const;
}
