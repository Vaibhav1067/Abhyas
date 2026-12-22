import { useEffect } from 'react';
import { type SharedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { useIdleMotion } from './useFocused';

/**
 * Seconds since mount for idle motion (lava, contours). Frozen under reduce motion, behind
 * another screen and until `enabled` (e.g. the canvas has a size), so nothing ticks that isn't seen.
 */
export function useIdleClock(enabled = true): SharedValue<number> {
  const idle = useIdleMotion();
  const t = useSharedValue(0);
  const clock = useFrameCallback((f) => {
    t.set(t.get() + (f.timeSincePreviousFrame ?? 16) / 1000);
  }, false);
  useEffect(() => {
    clock.setActive(enabled && idle);
  }, [clock, enabled, idle]);
  return t;
}
