import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';

const duration = 300;
const front = { showingFront: true, revealed: false, turning: false };

/** Drives both card faces on the native animation timeline. React exposes only the current face to accessibility. */
export function useCardFlip() {
  const [face, setFace] = useState(front);
  const angle = useRef(new Animated.Value(0)).current;
  const running = useRef<{
    toBack: boolean;
    midpoint?: ReturnType<typeof setTimeout>;
  } | null>(null);

  const stop = useCallback(() => {
    const previous = running.current;
    running.current = null;
    if (previous?.midpoint !== undefined) clearTimeout(previous.midpoint);
    angle.stopAnimation();
    return previous;
  }, [angle]);

  const applyFace = useCallback((toBack: boolean, turning = false) => {
    setFace(previous => ({
      showingFront: !toBack,
      revealed: previous.revealed || toBack,
      turning,
    }));
  }, []);

  const finish = useCallback(() => {
    const previous = stop();
    if (!previous) return;
    angle.setValue(previous.toBack ? 180 : 0);
    applyFace(previous.toBack);
  }, [angle, applyFace, stop]);

  const reset = useCallback(() => {
    stop();
    angle.setValue(0);
    setFace(front);
  }, [angle, stop]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  useEffect(() => {
    const active = running.current;
    if (!face.turning || !active) return;

    // Both faces have mounted. Start one native rotation and switch interaction at its midpoint.
    active.midpoint = setTimeout(() => {
      if (running.current === active) applyFace(active.toBack, true);
    }, duration / 2);
    Animated.timing(angle, {
      toValue: active.toBack ? 180 : 0,
      duration,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      if (running.current === active) finish();
    });
  }, [angle, applyFace, face.turning, finish]);

  function flip(animate: boolean) {
    if (running.current) return;
    const toBack = face.showingFront;
    if (!animate) {
      angle.setValue(toBack ? 180 : 0);
      applyFace(toBack);
      return;
    }
    running.current = { toBack };
    setFace(previous => ({ ...previous, turning: true }));
  }

  function cancel() {
    if (!stop()) return;
    angle.setValue(face.showingFront ? 0 : 180);
    setFace(previous => ({ ...previous, turning: false }));
  }

  return { ...face, angle, flip, finish, reset, cancel };
}
