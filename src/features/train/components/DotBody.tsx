import { Canvas, createPicture, Picture } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  Easing,
  useAnimatedReaction,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { bodyDots, muscleAt } from '@/domain/body';
import type { Muscle } from '@/domain/exercises';
import { BODY_MUSCLES } from '@/domain/muscles';
import { useTheme } from '@/theme/ThemeProvider';
import { useFocused } from '@/ui/useFocused';
import { useIdleClock } from '@/ui/useIdleClock';

import { bodyPaints, drawBody } from '../drawBody';

/** a slow turn and a pulse: more frames than this look the same */
const FPS = 20;
const ROWS = 54;
/** seconds for one turn */
const TURN = 20;
/** where it starts: three quarters from the front, and turned this much further while it builds up */
const [START, ARRIVES] = [-0.45, -2.7];
const COLD = BODY_MUSCLES.map(() => 0);
/** units above the head, and under the feet for the stand */
const [ABOVE, BELOW] = [4, 9];

type Props = {
  /** 0–1 per BODY_MUSCLES */
  heat: number[];
  picked: Muscle | null;
  onPick: (muscle: Muscle | null) => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * The body as dots, turning on its stand: worked muscles glow and cool down again, a pulse runs out
 * from the heart. Drag to turn it, tap a muscle to pick it; it waits while one is picked.
 * Decorative: the tile has the words. Reduce motion: still, but it can be turned.
 */
export function DotBody({ heat, picked, onPick, style }: Props) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const focused = useFocused();
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const scale = h / (100 + ABOVE + BELOW);
  const body = useMemo(() => bodyDots(ROWS, BODY_MUSCLES), []);
  const paints = useMemo(() => bodyPaints(c, (100 * scale) / ROWS), [c, scale]);

  const clock = useIdleClock(w > 0, FPS);
  /** what it turned by itself, and what a finger turned it */
  const own = useSharedValue(START);
  const spin = useSharedValue(0);
  const from = useSharedValue(0);
  const held = useSharedValue(false);
  const chosen = picked ? BODY_MUSCLES.indexOf(picked) : -1;
  const waits = !!picked;
  useAnimatedReaction(
    () => clock.get(),
    (now, was) => {
      if (was === null || waits || held.get()) return;
      own.set(own.get() + ((now - was) / TURN) * 2 * Math.PI);
    },
  );

  const grown = useSharedValue(reduceMotion ? 1 : 0);
  const cool = useSharedValue(COLD);
  const warm = useSharedValue(COLD);
  const warming = useSharedValue(1);
  useEffect(() => {
    // trained on another screen: it warms up when it can be seen
    if (!focused || !w) return;
    const ease = { duration: reduceMotion ? 0 : 1600, easing: Easing.out(Easing.quad) };
    grown.set(withTiming(1, ease));
    scheduleOnUI(() => {
      'worklet';
      cool.set(warm.get());
      warm.set(heat);
      warming.set(0);
      warming.set(withTiming(1, ease));
    });
  }, [heat, focused, w, reduceMotion, grown, cool, warm, warming]);

  const pick = (i: number) => onPick(i < 0 || i === chosen ? null : BODY_MUSCLES[i]);
  const tap = Gesture.Tap().onEnd((e) => {
    const [x, y] = [(e.x - w / 2) / scale, 100 + ABOVE - e.y / scale];
    scheduleOnRN(pick, muscleAt(body, own.get() + spin.get(), x, y));
  });
  const pan = Gesture.Pan()
    // clearly sideways, or it is the page scrolling
    .activeOffsetX([-6, 6])
    .failOffsetY([-14, 14])
    .onStart(() => {
      held.set(true);
      from.set(spin.get());
    })
    .onUpdate((e) => {
      spin.set(from.get() + e.translationX / (scale * 20));
    })
    .onEnd((e) => {
      if (reduceMotion) return;
      spin.set(withDecay({ velocity: e.velocityX / (scale * 20), deceleration: 0.996 }));
    })
    .onFinalize(() => {
      held.set(false);
    });

  const picture = useDerivedValue(() => {
    const k = warming.get();
    const [a, b] = [cool.get(), warm.get()];
    const view = {
      cx: w / 2,
      top: ABOVE * scale,
      scale,
      turn: own.get() + spin.get() + (1 - grown.get()) * ARRIVES,
      time: clock.get(),
      grown: grown.get(),
      heat: b.map((to, i) => a[i] + (to - a[i]) * k),
      picked: chosen,
    };
    return createPicture((canvas) => drawBody(canvas, body, view, paints), {
      width: w,
      height: h,
    });
  });

  return (
    <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
      <View
        style={style}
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
