import { useEffect } from 'react';
import {
  type SharedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';

/**
 * Seconds since mount for idle motion (lava, contours). Frozen under reduce motion and until
 * `enabled` (e.g. the canvas has a size), so nothing ticks that isn't drawn.
 */
export function useIdleClock(enabled = true): SharedValue<number> {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);
  const clock = useFrameCallback((f) => {
    t.set(t.get() + (f.timeSincePreviousFrame ?? 16) / 1000);
  }, false);
  useEffect(() => {
    clock.setActive(enabled && !reduceMotion);
  }, [clock, enabled, reduceMotion]);
  return t;
}
