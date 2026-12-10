import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';

import { translate } from '@/locales/i18n';
import { styles } from './styles';

/** Activity indicator with no invented percentage or byte count. Static under
 * Reduce Motion; animation lifetime follows the visible download indicator.
 */
export function IndeterminateProgress({ testID }: { testID: string }) {
  const position = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let active = true;
    let changed = false;
    const update = (value: boolean) => {
      if (active) setReduceMotion(value);
    };
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      value => {
        changed = true;
        update(value);
      },
    );
    AccessibilityInfo.isReduceMotionEnabled().then(
      value => {
        if (!changed) update(value);
      },
      () => {},
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  useEffect(() => {
    position.setValue(0);
    if (reduceMotion || width <= 0) return;
    // A continuous sweep communicates pending work, not estimated completion.
    const animation = Animated.loop(
      Animated.timing(position, {
        toValue: 1,
        duration: 1400,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [position, reduceMotion, width]);
  return (
    <View
      style={styles.track}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      accessibilityRole="progressbar"
      accessibilityLabel={translate('download.progress')}
      accessibilityState={{ busy: true }}
      testID={testID}
    >
      <Animated.View
        style={[
          styles.fill,
          {
            width: '32%',
            transform: [
              {
                translateX: reduceMotion
                  ? width * 0.34
                  : position.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-width * 0.32, width],
                    }),
              },
            ],
          },
        ]}
      />
    </View>
  );
}
