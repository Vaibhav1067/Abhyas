import {
  Canvas,
  Circle,
  DashPathEffect,
  Group,
  Path,
  Skia,
  type SkPath,
} from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

import { Text } from './Text';
import { useIdleClock } from './useIdleClock';

/** trail waypoints, as fractions of the map (base bottom-left → summit top-right) */
const TRAIL: [number, number][] = [
  [0.1, 0.93],
  [0.42, 0.85],
  [0.2, 0.67],
  [0.52, 0.58],
  [0.36, 0.42],
  [0.62, 0.33],
  [0.72, 0.17],
];
/** the mini version is a mountain silhouette; the climber walks its left face to the peak */
const MOUNTAIN: [number, number][] = [
  [0, 1],
  [0.54, 0.3],
  [0.7, 0.56],
  [0.8, 0.46],
  [1, 1],
];
const MINI_PEAK = MOUNTAIN[1];
const PEAK = { x: 0.72, y: 0.17 };
const CONTOURS = 8;
const CONTOUR_PTS = 44;
const SAMPLES = 120;

/** Smooth curve through points (Catmull-Rom → cubic Béziers). */
function smooth(pts: [number, number][], w: number, h: number): SkPath {
  const p = pts.map(([x, y]) => [x * w, y * h]);
  const b = Skia.PathBuilder.Make().moveTo(p[0][0], p[0][1]);
  for (let i = 0; i < p.length - 1; i++) {
    const [p0, p1, p2, p3] = [
      p[Math.max(i - 1, 0)],
      p[i],
      p[i + 1],
      p[Math.min(i + 2, p.length - 1)],
    ];
    b.cubicTo(
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1],
    );
  }
  return b.detach();
}

/** Straight segments through points: mountains read as mountains with sharp ridges. */
function poly(pts: [number, number][], w: number, h: number, close = false): SkPath {
  const b = Skia.PathBuilder.Make().moveTo(pts[0][0] * w, pts[0][1] * h);
  for (const [x, y] of pts.slice(1)) b.lineTo(x * w, y * h);
  if (close) b.close();
  return b.detach();
}

/** Evenly spaced points along a path, so a worklet can place the climber without Skia measure. */
function sample(path: SkPath): { xs: number[]; ys: number[] } {
  const contour = Skia.ContourMeasureIter(path, false, 1).next();
  const xs: number[] = [];
  const ys: number[] = [];
  const len = contour?.length() ?? 0;
  for (let i = 0; i <= SAMPLES; i++) {
    const [pos] = contour ? contour.getPosTan((i / SAMPLES) * len) : [{ x: 0, y: 0 }];
    xs.push(pos.x);
    ys.push(pos.y);
  }
  return { xs, ys };
}

type Props = {
  camp: number;
  summit: number;
  /** a mountain silhouette with a summit flag and the climber, for small tiles */
  mini?: boolean;
  accessibilityLabel?: string;
};

/**
 * The DSA climb: drifting topo contours, a dotted trail from base to summit and a red climber
 * that springs to the current camp. Fills its parent (a `map` tile). Reduce motion: still.
 */
export function SummitMap({ camp, summit, mini, accessibilityLabel }: Props) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const t = useIdleClock(w > 0 && !mini);

  const trail = useMemo(
    () => (w ? (mini ? poly(MOUNTAIN.slice(0, 2), w, h) : smooth(TRAIL, w, h)) : null),
    [w, h, mini],
  );
  const mountain = useMemo(() => (w && mini ? poly(MOUNTAIN, w, h, true) : null), [w, h, mini]);
  const flag = useMemo(() => {
    if (!w) return null;
    if (mini) {
      // a pole and pennant planted on the summit
      const [x, y] = [MINI_PEAK[0] * w, MINI_PEAK[1] * h];
      return Skia.PathBuilder.Make()
        .moveTo(x, y - 15)
        .lineTo(x + 10, y - 11.5)
        .lineTo(x, y - 8)
        .close()
        .addRect({ x: x - 1, y: y - 15, width: 2, height: 15 })
        .detach();
    }
    const [x, y] = [PEAK.x * w, PEAK.y * h];
    return Skia.PathBuilder.Make()
      .moveTo(x - 8, y + 4)
      .lineTo(x, y - 9)
      .lineTo(x + 8, y + 4)
      .close()
      .detach();
  }, [w, h, mini]);
  const pts = useMemo(() => (trail ? sample(trail) : { xs: [0], ys: [0] }), [trail]);

  const p = useSharedValue(0);
  useEffect(() => {
    const to = Math.max(0, Math.min(camp / summit, 1));
    p.set(reduceMotion ? to : withSpring(to, motion.climb));
  }, [camp, summit, reduceMotion, p]);

  const climberX = useDerivedValue(() => {
    const f = p.get() * (pts.xs.length - 1);
    const i = Math.floor(f);
    const j = Math.min(i + 1, pts.xs.length - 1);
    return pts.xs[i] + (pts.xs[j] - pts.xs[i]) * (f - i);
  });
  const climberY = useDerivedValue(() => {
    const f = p.get() * (pts.ys.length - 1);
    const i = Math.floor(f);
    const j = Math.min(i + 1, pts.ys.length - 1);
    return pts.ys[i] + (pts.ys[j] - pts.ys[i]) * (f - i);
  });

  // concentric, wobbly rings around the summit whose wobble drifts slowly
  const contours = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    if (!w || mini) return b.detach();
    const time = t.get() * 0.12;
    const cx = PEAK.x * w;
    const cy = PEAK.y * h;
    for (let k = 1; k <= CONTOURS; k++) {
      const base = k * Math.max(w, h) * 0.1;
      for (let i = 0; i <= CONTOUR_PTS; i++) {
        const a = (i / CONTOUR_PTS) * Math.PI * 2;
        const wobble =
          1 +
          0.13 * Math.sin(a * 3 + k * 0.7 + time) +
          0.07 * Math.sin(a * 5 - k * 0.4 - time * 1.3);
        const x = cx + Math.cos(a) * base * wobble * 1.15;
        const y = cy + Math.sin(a) * base * wobble * 0.85;
        if (i === 0) b.moveTo(x, y);
        else b.lineTo(x, y);
      }
      b.close();
    }
    return b.detach();
  });

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessible={!!accessibilityLabel}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {trail ? (
        <Canvas style={StyleSheet.absoluteFill}>
          {!mini && <Path path={contours} style="stroke" strokeWidth={1.2} color={c.contour} />}
          {mountain ? (
            <Group>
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
                path={trail}
                style="stroke"
                strokeWidth={4.5}
                strokeCap="round"
                color={c.onTile}
                end={p}
              />
              {flag ? <Path path={flag} color={c.onTile} /> : null}
            </Group>
          ) : (
            <Group>
              <Path path={trail} style="stroke" strokeWidth={3} strokeCap="round" color={c.trail}>
                <DashPathEffect intervals={[0.1, 8]} />
              </Path>
              <Path
                path={trail}
                style="stroke"
                strokeWidth={3}
                strokeCap="round"
                color={c.trail}
                end={p}
              />
              {flag ? <Path path={flag} color={c.trail} /> : null}
            </Group>
          )}
          <Circle cx={climberX} cy={climberY} r={mini ? 7 : 11} color={mini ? c.dsaTile : c.map} />
          <Circle cx={climberX} cy={climberY} r={mini ? 5 : 7.5} color={c.alert} />
        </Canvas>
      ) : null}
      {!mini && w > 0 ? (
        <Text
          variant="label"
          color="ink"
          style={[styles.summit, { left: PEAK.x * w + 14, top: PEAK.y * h - 12 }]}
        >
          {strings.code.summit}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ summit: { position: 'absolute' } });
