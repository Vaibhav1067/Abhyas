import { useEffect } from 'react';
import { type SharedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { useIdleMotion } from './useFocused';

/**
 * Seconds since mount for idle motion (lava, sky, fire), in steps of `fps`: slow things look the same
 * at 30 and cost half, a quarter on a 120 Hz screen. Frozen under reduce motion, behind another
 * screen and until `enabled` (e.g. the canvas has a size), so nothing ticks that isn't seen.
 */
export function useIdleClock(enabled = true, fps = 30): SharedValue<number> {
  const idle = useIdleMotion();
  const passed = useSharedValue(0);
  const t = useSharedValue(0);
  const clock = useFrameCallback((f) => {
    passed.set(passed.get() + (f.timeSincePreviousFrame ?? 16) / 1000);
    const step = Math.floor(passed.get() * fps) / fps;
    if (step !== t.get()) t.set(step);
  }, false);
  useEffect(() => {
    clock.setActive(enabled && idle);
  }, [clock, enabled, idle]);
  return t;
}
