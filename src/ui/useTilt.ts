import { Accelerometer } from 'expo-sensors';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import {
  makeMutable,
  type SharedValue,
  useAnimatedReaction,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { motion } from '@/theme/tokens';

import { useIdleMotion } from './useFocused';

/** Which way things fall on the screen, in g: x + = to the right, y + = down. */
type Gravity = { x: SharedValue<number>; y: SharedValue<number> };

// one sensor for the whole app, however many tiles move with it
const gravity: Gravity = { x: makeMutable(0), y: makeMutable(1) };
/** x again, slower: a hand's jitter doesn't slosh a liquid */
const lean = makeMutable(0);
let [downX, downY, slowX, shownX] = [0, 1, 0, 0];
/** g; a smaller change moves a surface by a pixel or so, but would keep every spring running */
const LEAST_LEAN = 0.02;
let users = 0;
let sensor: { remove: () => void } | null = null;

function listen() {
  Accelerometer.setUpdateInterval(60);
  // Android reports the reaction to gravity, iOS gravity itself: hence the sign flip
  const sign = Platform.OS === 'ios' ? 1 : -1;
  return Accelerometer.addListener(({ x, y }) => {
    downX += (sign * x - downX) * 0.5;
    downY += (sign * -y - downY) * 0.5;
    slowX += (sign * x - slowX) * 0.15;
    gravity.x.set(downX);
    gravity.y.set(downY);
    if (Math.abs(slowX - shownX) > LEAST_LEAN) {
      shownX = slowX;
      lean.set(slowX);
    }
  });
}

/** The phone's gravity while idle motion may run. It keeps its last value when it may not. */
export function useGravity(): Gravity {
  const idle = useIdleMotion();
  useEffect(() => {
    if (!idle) return;
    if (users++ === 0) sensor = listen();
    return () => {
      if (--users > 0) return;
      sensor?.remove();
      sensor = null;
    };
  }, [idle]);
  return gravity;
}

/** Phone lean as −1…1 (+ = right edge down), following like a liquid does. */
export function useTilt(): SharedValue<number> {
  const idle = useIdleMotion();
  useGravity();
  const tilt = useSharedValue(0);
  useAnimatedReaction(
    // still behind another screen, where the sensor may be on for the one in front
    () => (idle ? Math.max(-1, Math.min(1, lean.get())) : null),
    (to, was) => {
      if (to !== null && to !== was) tilt.set(withSpring(to, motion.liquid));
    },
  );
  return tilt;
}
