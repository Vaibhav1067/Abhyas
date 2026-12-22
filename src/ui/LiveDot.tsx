import { useEffect } from 'react';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/theme/ThemeProvider';

import { useIdleMotion } from './useFocused';

const SIZE = 6;

/** A 6 px red dot that blinks once a second: "this is live, today". Steady under reduce motion and off screen. */
export function LiveDot() {
  const { c } = useTheme();
  const idle = useIdleMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!idle) return;
    const ease = { duration: 500, easing: Easing.inOut(Easing.quad) };
    o.set(withRepeat(withSequence(withTiming(0.15, ease), withTiming(1, ease)), -1));
    return () => {
      cancelAnimation(o);
      o.set(1);
    };
  }, [o, idle]);
  const blink = useAnimatedStyle(() => ({ opacity: o.get() }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[
        { width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: c.alert },
        blink,
      ]}
    />
  );
}
