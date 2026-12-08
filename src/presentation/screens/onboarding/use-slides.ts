import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  PanResponder,
  useWindowDimensions,
} from 'react-native';

import { slideCount } from './slides';
const transitionMs = 280;

/** Owns only presentation state. Completion remains in the existing workspace flow. */
export function useOnboardingSlides(busy: boolean, skip: () => void) {
  const [page, setPage] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [opacity] = useState(() => new Animated.Value(1));
  const [translateX] = useState(() => new Animated.Value(0));
  const { width } = useWindowDimensions();
  const previousPage = useRef(page);
  const move = (delta: number) => {
    if (!busy)
      setPage(current =>
        Math.max(0, Math.min(slideCount - 1, current + delta)),
      );
  };

  useEffect(() => {
    let active = true;
    let receivedEvent = false;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      value => {
        receivedEvent = true;
        setReduceMotion(value);
      },
    );
    AccessibilityInfo.isReduceMotionEnabled().then(
      value => {
        if (active && !receivedEvent) setReduceMotion(value);
      },
      () => {},
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const direction = Math.sign(page - previousPage.current);
    const changed = direction !== 0;
    previousPage.current = page;
    opacity.stopAnimation();
    translateX.stopAnimation();
    if (reduceMotion || !changed) {
      opacity.setValue(1);
      translateX.setValue(0);
      return;
    }
    opacity.setValue(0.65);
    translateX.setValue(direction * width * 0.3);
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: transitionMs,
        useNativeDriver: true,
      }),
      Animated.timing(translateX, {
        toValue: 0,
        duration: transitionMs,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [page, opacity, translateX, reduceMotion, width]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (!busy) {
          if (page > 0) setPage(current => current - 1);
          else skip();
        }
        return true;
      },
    );
    return () => subscription.remove();
  }, [busy, page, skip]);

  const gestures = useMemo(
    () =>
      PanResponder.create({
        // Leave vertical scroll and taps to native controls, especially at large fonts.
        onMoveShouldSetPanResponder: (_, gesture) =>
          !busy &&
          Math.abs(gesture.dx) > 18 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
        onPanResponderGrant: () => {
          translateX.stopAnimation();
          opacity.stopAnimation();
          opacity.setValue(1);
        },
        onPanResponderMove: (_, gesture) => {
          if (busy || reduceMotion) return;
          // Resist the outer edges; a horizontal drag must not steal vertical scrolling.
          const edge =
            (page === 0 && gesture.dx > 0) ||
            (page === slideCount - 1 && gesture.dx < 0);
          const offset = gesture.dx * (edge ? 0.2 : 1);
          translateX.setValue(
            Math.max(-width * 0.45, Math.min(width * 0.45, offset)),
          );
        },
        onPanResponderRelease: (_, gesture) => {
          const next = Math.max(
            0,
            Math.min(slideCount - 1, page + (gesture.dx < 0 ? 1 : -1)),
          );
          if (
            busy ||
            Math.abs(gesture.dx) < 55 ||
            Math.abs(gesture.dx) <= Math.abs(gesture.dy) * 1.5 ||
            next === page
          ) {
            if (reduceMotion) translateX.setValue(0);
            else
              Animated.timing(translateX, {
                toValue: 0,
                duration: transitionMs,
                useNativeDriver: true,
              }).start();
            return;
          }
          setPage(next);
        },
        onPanResponderTerminate: () => {
          if (reduceMotion) translateX.setValue(0);
          else
            Animated.timing(translateX, {
              toValue: 0,
              duration: transitionMs,
              useNativeDriver: true,
            }).start();
        },
      }),
    [busy, page, width, opacity, translateX, reduceMotion],
  );

  return { page, move, opacity, translateX, gestures: gestures.panHandlers };
}
