import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing } from 'react-native';

import { styles } from '../../styles';

const highlightFadeMs = 220;

/** Fade only the selection background so the text and row layout stay in place. */
export function ReaderSentenceHighlight({
  reduceMotion,
  active = true,
}: {
  reduceMotion: boolean;
  active?: boolean;
}) {
  const [opacity] = useState(
    () => new Animated.Value(reduceMotion && active ? 1 : 0),
  );
  const opacityStyle = useMemo(
    () => ({ opacity: reduceMotion ? (active ? 1 : 0) : opacity }),
    [opacity, reduceMotion, active],
  );

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(active ? 1 : 0);
      return;
    }
    const animation = Animated.timing(opacity, {
      toValue: active ? 1 : 0,
      duration: highlightFadeMs,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [opacity, reduceMotion, active]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.currentHighlight, opacityStyle]}
    />
  );
}
