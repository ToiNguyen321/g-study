import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing } from 'react-native';

import { styles } from '../../styles';

const highlightFadeMs = 160;

/** Fade only the selection background so the text and row layout stay in place. */
export function ReaderSentenceHighlight({
  reduceMotion,
}: {
  reduceMotion: boolean;
}) {
  const [opacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const opacityStyle = useMemo(
    () => ({ opacity: reduceMotion ? 1 : opacity }),
    [opacity, reduceMotion],
  );

  useEffect(() => {
    if (reduceMotion) return;
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: highlightFadeMs,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [opacity, reduceMotion]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.currentHighlight, opacityStyle]}
    />
  );
}
