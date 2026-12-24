import { Canvas, createPicture, Picture } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  Easing,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { climberAt, TRAIL } from '@/domain/mountain';
import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

import { cutSheets, drawMountain, mountainColors } from './drawMountain';
import { useFocused } from './useFocused';
import { useIdleClock } from './useIdleClock';
import { useTilt } from './useTilt';

/** height (in half widths) the mountain needs with its flag, and px kept free under it */
const TALL = 1.62;
const BELOW = 110;

type Props = { camp: number; summit: number };

/**
 * The climb as a mountain of stacked paper that fills its tile (`BentoTile clip`): every sheet
 * climbed turns green, the climber walks the trail to the flag. Turns under a finger and swings back,
 * leans with the phone. Decorative: the tile says the numbers. Reduce motion: still, but it can be
 * turned.
 */
export function PaperMountain({ camp, summit }: Props) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const focused = useFocused();
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const colors = useMemo(() => mountainColors(c), [c]);
  const sheets = useMemo(() => cutSheets(), []);
  const scale = Math.min(w / 2, (h - BELOW) / TALL);

  const clock = useIdleClock(w > 0);
  const tilt = useTilt();
  const grown = useSharedValue(0);
  const p = useSharedValue(0);
  /** brings the climber to the front */
  const facing = useSharedValue(0);
  const spin = useSharedValue(0);
  const from = useSharedValue(0);

  useEffect(() => {
    if (!w) return;
    const ease = { duration: 1300, easing: Easing.out(Easing.quad) };
    grown.set(reduceMotion ? 1 : withTiming(1, ease));
  }, [w, reduceMotion, grown]);

  useEffect(() => {
    // solved on another screen: walk when it can be seen
    if (!focused) return;
    const to = Math.max(0, Math.min(camp / summit, 1));
    const turn = TRAIL.turns[Math.round(climberAt(TRAIL, to))] * 0.85;
    p.set(reduceMotion ? to : withSpring(to, motion.climb));
    facing.set(reduceMotion ? turn : withSpring(turn, motion.climb));
  }, [camp, summit, focused, reduceMotion, p, facing]);

  const pan = Gesture.Pan()
    // clearly sideways, or it is the page scrolling
    .activeOffsetX([-6, 6])
    .failOffsetY([-14, 14])
    .onStart(() => {
      from.set(spin.get());
    })
    .onUpdate((e) => {
      spin.set(from.get() + e.translationX / (scale * 0.8));
    })
    .onEnd((e) => {
      if (reduceMotion) return;
      const velocity = e.velocityX / (scale * 0.8);
      spin.set(
        withDecay({ velocity, deceleration: 0.997 }, (done) => {
          if (!done) return;
          // the short way home, however many times it went round
          spin.set(Math.atan2(Math.sin(spin.get()), Math.cos(spin.get())));
          spin.set(withDelay(900, withSpring(0, motion.climb)));
        }),
      );
    });

  const picture = useDerivedValue(() => {
    const time = clock.get();
    const turn =
      facing.get() +
      spin.get() +
      tilt.get() * 0.4 +
      Math.sin(time * 0.45) * 0.1 +
      // it turns into place as it rises
      (1 - grown.get()) * 1.4;
    return createPicture(
      (canvas) => {
        if (scale <= 0) return;
        const view = { cx: w / 2, cy: h / 2, scale, turn, time, p: p.get(), grown: grown.get() };
        drawMountain(canvas, sheets, view, colors);
      },
      { width: w, height: h },
    );
  });

  return (
    <GestureDetector gesture={pan}>
      <View
        style={StyleSheet.absoluteFill}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        {w > 0 ? (
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Picture picture={picture} />
          </Canvas>
        ) : null}
      </View>
    </GestureDetector>
  );
}
