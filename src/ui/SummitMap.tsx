import { Canvas, Circle, Path, Skia, type SkPath } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

import { useFocused } from './useFocused';
import { useIdleClock } from './useIdleClock';

/** outline, as fractions of the box; the climber walks its left face to the peak */
const MOUNTAIN: [number, number][] = [
  [0, 1],
  [0.54, 0.3],
  [0.7, 0.56],
  [0.8, 0.46],
  [1, 1],
];
const [FOOT, PEAK] = MOUNTAIN;
/** the pennant, px */
const FLAG = { pole: 16, height: 8, length: 12 };

/** Straight segments through points: mountains read as mountains with sharp ridges. */
function poly(pts: [number, number][], w: number, h: number, close = false): SkPath {
  const b = Skia.PathBuilder.Make().moveTo(pts[0][0] * w, pts[0][1] * h);
  for (const [x, y] of pts.slice(1)) b.lineTo(x * w, y * h);
  if (close) b.close();
  return b.detach();
}

/**
 * The climb in a small tile: a mountain's silhouette with a waving flag and the red climber, who
 * springs to the current camp. Fills its parent. Decorative: the tile says the numbers.
 */
export function SummitMap({ camp, summit }: { camp: number; summit: number }) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const focused = useFocused();
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const t = useIdleClock(w > 0);
  const face = useMemo(() => (w ? poly([FOOT, PEAK], w, h) : null), [w, h]);
  const mountain = useMemo(() => (w ? poly(MOUNTAIN, w, h, true) : null), [w, h]);

  const p = useSharedValue(0);
  useEffect(() => {
    // solved on another screen: walk when it can be seen
    if (!focused) return;
    const to = Math.max(0, Math.min(camp / summit, 1));
    p.set(reduceMotion ? to : withSpring(to, motion.climb));
  }, [camp, summit, focused, reduceMotion, p]);

  const climberX = useDerivedValue(() => (FOOT[0] + (PEAK[0] - FOOT[0]) * p.get()) * w);
  const climberY = useDerivedValue(() => (FOOT[1] + (PEAK[1] - FOOT[1]) * p.get()) * h);

  // half the frames are plenty for a flag this small
  const frame = useDerivedValue(() => Math.floor(t.get() * 30));
  const flag = useDerivedValue(() => {
    const [x, y] = [PEAK[0] * w, PEAK[1] * h];
    const time = frame.get() / 30;
    const wave = (i: number) => Math.sin(time * 5 - i * 1.4) * i * 0.35;
    const b = Skia.PathBuilder.Make().moveTo(x, y - FLAG.pole);
    for (let i = 1; i <= 4; i++) {
      b.lineTo(x + (i / 4) * FLAG.length, y - FLAG.pole + (i / 8) * FLAG.height + wave(i));
    }
    for (let i = 3; i >= 0; i--) {
      b.lineTo(x + (i / 4) * FLAG.length, y - FLAG.pole + (1 - i / 8) * FLAG.height + wave(i));
    }
    b.close().addRect(Skia.XYWHRect(x - 1, y - FLAG.pole, 2, FLAG.pole));
    return b.detach();
  });

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {mountain && face ? (
        <Canvas style={StyleSheet.absoluteFill}>
          <Path path={mountain} color={c.onTile} opacity={0.14} />
          <Path
            path={mountain}
            style="stroke"
            strokeWidth={2.5}
            strokeJoin="round"
            color={c.onTile}
          />
          {/* the climbed part of the face, drawn heavier */}
          <Path
            path={face}
            style="stroke"
            strokeWidth={4.5}
            strokeCap="round"
            color={c.onTile}
            end={p}
          />
          <Path path={flag} color={c.onTile} />
          <Circle cx={climberX} cy={climberY} r={7} color={c.dsaTile} />
          <Circle cx={climberX} cy={climberY} r={5} color={c.alert} />
        </Canvas>
      ) : null}
    </View>
  );
}
