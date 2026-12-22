import {
  Blur,
  Canvas,
  ColorMatrix,
  Group,
  LinearGradient,
  Paint,
  Path,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { Accelerometer } from 'expo-sensors';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import {
  type SharedValue,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { motion } from '@/theme/tokens';

import { useIdleMotion } from './useFocused';
import { useIdleClock } from './useIdleClock';

/** The canvas overhangs the tile so the blur never eats the liquid's sides and bottom. */
const BLEED = 24;
const SEGMENTS = 28;
/** blobs never float into the tile's label row */
const LABEL_ZONE = 34;
/** Gaussian sigma; blobs closer than ~2× this melt into each other */
const GOO = 7;
/** alpha' = 20·alpha − 10: everything above half-opacity becomes solid, the rest vanishes */
const THRESHOLD = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 20, -10];
/** depth (px) over which the sheen colour at the surface fades into the liquid colour */
const SHEEN_DEPTH = 46;

/**
 * Phone lean as −1…1 (+ = right edge down), low-pass filtered so hand jitter doesn't slosh.
 * Android reports the reaction to gravity, iOS gravity itself: hence the sign flip.
 */
function useTilt(enabled: boolean): SharedValue<number> {
  const tilt = useSharedValue(0);
  useEffect(() => {
    if (!enabled) return;
    Accelerometer.setUpdateInterval(60);
    // from where it stands: coming back to a screen must not level the liquid first
    let filtered = tilt.get();
    const sub = Accelerometer.addListener(({ x }) => {
      const lean = Platform.OS === 'ios' ? x : -x;
      filtered += (lean - filtered) * 0.15;
      tilt.set(withSpring(Math.max(-1, Math.min(1, filtered)), motion.liquid));
    });
    return () => sub.remove();
  }, [enabled, tilt]);
  return tilt;
}

type Props = {
  /** 0–1 of the tile's height; springs (pours) to new values */
  level: number;
  color: string;
  /** a meniscus line in its own colour (Night water) */
  surfaceColor?: string;
  /** colour just under the surface, fading into `color` with depth (Night water's blue sheen) */
  sheenColor?: string;
  /** blobs that rise out of the liquid and sink back (0–3) */
  blobs?: number;
};

/**
 * Skia metaball liquid that fills its parent: a sloshing surface plus a few lava-lamp blobs,
 * merged by blur + alpha threshold. Tilts with the phone. Reduce motion: frozen and level.
 * The parent tile must clip (`BentoTile clip`).
 */
export function LavaFill({ level, color, surfaceColor, sheenColor, blobs = 2 }: Props) {
  const reduceMotion = useReducedMotion();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const { w, h } = size;
  const W = w + BLEED * 2;
  const H = h + BLEED * 2;

  const t = useIdleClock(w > 0);

  const lv = useSharedValue(level);
  useEffect(() => {
    const to = Math.max(0, Math.min(level, 1));
    lv.set(reduceMotion ? to : withSpring(to, motion.liquid));
  }, [level, reduceMotion, lv]);

  const tilt = useTilt(useIdleMotion());

  const surfaceY = (x: number, time: number, base: number, lean: number) => {
    'worklet';
    const u = x / W - 0.5;
    return (
      base -
      lean * u * 2 +
      (2.5 + 1.5 * Math.sin(time * 0.7)) * Math.sin(x * 0.045 + time * 1.6) +
      1.4 * Math.sin(x * 0.11 - time * 2.3)
    );
  };

  const liquid = useDerivedValue(() => {
    const time = t.get();
    const depth = h * lv.get();
    const base = BLEED + h - depth;
    const lean = tilt.get() * h * 0.22;
    const b = Skia.PathBuilder.Make().moveTo(0, H);
    for (let i = 0; i <= SEGMENTS; i++) {
      const x = (i / SEGMENTS) * W;
      b.lineTo(x, surfaceY(x, time, base, lean));
    }
    b.lineTo(W, H).close();
    // lava-lamp blobs: rise out of the liquid, pinch off, float, sink back
    for (let i = 0; i < blobs; i++) {
      const r = w * (0.1 + 0.025 * i);
      const x = BLEED + w * ((i + 0.5) / blobs) + w * 0.1 * Math.sin(time * 0.31 * (i + 1) + i * 2);
      const rise = 0.5 + 0.5 * Math.sin(time * (0.38 + 0.11 * i) + i * 2.4);
      const y = Math.max(
        BLEED + r + LABEL_ZONE,
        base + depth * 0.45 - (depth * 0.45 + r * 2.6) * rise,
      );
      if (depth > r) b.addCircle(x, y, r);
    }
    return b.detach();
  });

  const meniscus = useDerivedValue(() => {
    const time = t.get();
    const base = BLEED + h - h * lv.get();
    const lean = tilt.get() * h * 0.22;
    const b = Skia.PathBuilder.Make();
    for (let i = 0; i <= SEGMENTS; i++) {
      const x = (i / SEGMENTS) * W;
      const y = surfaceY(x, time, base, lean);
      if (i === 0) b.moveTo(x, y);
      else b.lineTo(x, y);
    }
    return b.detach();
  });

  // vertical gradient anchored to the resting surface line, so the sheen rides the level
  const sheenFrom = useDerivedValue(() => vec(0, BLEED + h - h * lv.get() - 6));
  const sheenTo = useDerivedValue(() => vec(0, BLEED + h - h * lv.get() + SHEEN_DEPTH));

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {w > 0 && (
        <Canvas style={{ position: 'absolute', left: -BLEED, top: -BLEED, width: W, height: H }}>
          <Group
            layer={
              <Paint>
                <Blur blur={GOO} />
                <ColorMatrix matrix={THRESHOLD} />
              </Paint>
            }
          >
            <Path path={liquid} color={color}>
              {sheenColor ? (
                <LinearGradient start={sheenFrom} end={sheenTo} colors={[sheenColor, color]} />
              ) : null}
            </Path>
          </Group>
          {surfaceColor ? (
            <Path
              path={meniscus}
              style="stroke"
              strokeWidth={3}
              strokeCap="round"
              color={surfaceColor}
            />
          ) : null}
        </Canvas>
      )}
    </View>
  );
}
