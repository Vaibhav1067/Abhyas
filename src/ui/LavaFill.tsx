import {
  Blur,
  Canvas,
  ColorMatrix,
  createPicture,
  Group,
  LinearGradient,
  Paint,
  Path,
  Picture,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  type DerivedValue,
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

import { drawHeap, drawScoop, powderColors, powderPress, scoopShapes } from './drawPowder';
import {
  addBlobs,
  addBody,
  addDrop,
  addStream,
  addSurface,
  BLEED,
  POUR_HITS,
  pourStir,
  type Surface,
  surfaceY,
} from './liquid';
import { fallTime, pourMore, riseDelay, type Serving, settledAt } from './powder';
import { useFocused } from './useFocused';
import { useIdleClock } from './useIdleClock';
import { useTilt } from './useTilt';

/** Gaussian sigma; blobs closer than ~2× this melt into each other */
const GOO = 7;
/** alpha' = 20·alpha − 10: everything above half-opacity becomes solid, the rest vanishes */
const THRESHOLD = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 20, -10];
/** depth (px) over which the sheen colour at the surface fades into the liquid colour */
const SHEEN_DEPTH = 46;

/** Something that bobs on the surface: a square of `size`, kept between `top` and `bottom`. */
export type LavaFloat = {
  node: ReactNode;
  size: number;
  /** distances from the tile's edges the square never crosses */
  right: number;
  top: number;
  bottom: number;
};

/** How far down the square the surface cuts it while it floats freely. */
const WATERLINE = 0.74;
/** Most it leans with the surface, in radians: more would swing its corners past `top` / `bottom`. */
const MAX_LEAN = 0.2;
/** Pushed this many px below where it would float, it shows fully through the liquid. */
const SUNK = 14;

/** Where a floating square sits: `surface` and `slope` (dy/dx) are the liquid's under its centre. */
export function floatPose(
  surface: number,
  slope: number,
  h: number,
  { size, top, bottom }: Pick<LavaFloat, 'size' | 'top' | 'bottom'>,
) {
  'worklet';
  const free = surface - size * WATERLINE;
  const y = Math.min(Math.max(free, top), h - bottom - size);
  return {
    y,
    rotate: Math.max(-MAX_LEAN, Math.min(MAX_LEAN, Math.atan(slope))),
    // held under (a full tile, or text above it): the opaque liquid must not swallow it
    sunk: Math.max(0, Math.min(1, (y - free) / SUNK)),
  };
}

type FloatingProps = {
  float: LavaFloat;
  w: number;
  h: number;
  surface: DerivedValue<Surface>;
  /** the liquid's canvas */
  children: ReactNode;
};

/**
 * Draws the float behind the liquid, so the surface cuts it, and once more in front, which only
 * shows while it is held under. Decorative: hidden from screen readers.
 */
function Floating({ float, w, h, surface, children }: FloatingProps) {
  const reduceMotion = useReducedMotion();
  const { node, size, right } = float;
  // the limits move at the liquid's pace, so the float never jumps
  const top = useSharedValue(float.top);
  const bottom = useSharedValue(float.bottom);
  useEffect(() => {
    top.set(reduceMotion ? float.top : withSpring(float.top, motion.liquid));
    bottom.set(reduceMotion ? float.bottom : withSpring(float.bottom, motion.liquid));
  }, [float.top, float.bottom, reduceMotion, top, bottom]);

  const pose = useDerivedValue(() => {
    const x = BLEED + w - right - size / 2;
    const at = (dx: number) => surfaceY(x + dx, surface.get()) - BLEED;
    const slope = (at(size / 2) - at(-size / 2)) / size;
    return floatPose(at(0), slope, h, { size, top: top.get(), bottom: bottom.get() });
  });
  const behind = useAnimatedStyle(() => {
    const { y, rotate } = pose.get();
    return { transform: [{ translateY: y }, { rotate: `${rotate}rad` }] };
  });
  const front = useAnimatedStyle(() => {
    const { y, rotate, sunk } = pose.get();
    return { opacity: sunk, transform: [{ translateY: y }, { rotate: `${rotate}rad` }] };
  });

  const place = [styles.float, { right, width: size, height: size }];
  const hidden = {
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
  } as const;
  return (
    <>
      <Animated.View style={[place, behind]} {...hidden}>
        {node}
      </Animated.View>
      {children}
      <Animated.View style={[place, front]} {...hidden}>
        {node}
      </Animated.View>
    </>
  );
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
  /** rides the surface: height, waves and tilt */
  float?: LavaFloat;
  /**
   * a rise falls in from above: as a stream (true), or as powder from a scoop. Only while `level` is
   * the real one (loaded, of the day on screen), or browsing days would pour too
   */
  pours?: boolean | 'powder';
  /** a drop falls each time the level goes up a little: one a second under a timer */
  drips?: boolean;
};

/** where it falls in, as a share of the width: past the number, and before a timer's round dots */
const STREAM_X = 0.66;
const DROP_X = 0.795;
/** a smaller rise than this is a trickle nobody sees */
const LEAST_POUR = 0.01;

/**
 * Skia metaball liquid that fills its parent: a sloshing surface plus a few lava-lamp blobs,
 * merged by blur + alpha threshold. Tilts with the phone. Reduce motion: frozen and level.
 * The parent tile must clip (`BentoTile clip`).
 */
export function LavaFill({
  level,
  color,
  surfaceColor,
  sheenColor,
  blobs = 2,
  float,
  pours = false,
  drips = false,
}: Props) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const focused = useFocused();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const { w, h } = size;
  const W = w + BLEED * 2;
  const H = h + BLEED * 2;

  const t = useIdleClock(w > 0);
  const tilt = useTilt();

  const lv = useSharedValue(level);
  /** 0–1 through the pour or the drop on its way; 1 = nothing falls */
  const pour = useSharedValue(1);
  const drop = useSharedValue(1);
  const stream = useSharedValue(0);
  /** the powder on its way (null: none), and the seconds it has been */
  const serving = useSharedValue<Serving | null>(null);
  const poured = useSharedValue(0);
  const shown = useRef({ to: level, pours });
  useEffect(() => {
    const to = Math.max(0, Math.min(level, 1));
    // logged on another screen: it pours when it can be seen
    if (!focused && !reduceMotion) return;
    const was = shown.current;
    shown.current = { to, pours };
    if (reduceMotion) {
      lv.set(to);
      return;
    }
    if (to === was.to) return;
    const rise = to - was.to;
    if (pours && was.pours && rise > LEAST_POUR) {
      if (pours === 'powder') {
        scheduleOnUI(() => {
          'worklet';
          const { serving: next, at } = pourMore(serving.get(), poured.get(), rise);
          const end = settledAt(next);
          serving.set(next);
          poured.set(at);
          poured.set(
            withTiming(end, { duration: (end - at) * 1000, easing: Easing.linear }, (done) => {
              if (done) serving.set(null);
            }),
          );
          const wait = riseDelay(next, at, fallTime(h * (1 - lv.get()) - 62));
          lv.set(withDelay(wait * 1000, withSpring(to, motion.liquid)));
        });
        return;
      }
      const duration = 1000 + 700 * rise;
      scheduleOnUI(() => {
        'worklet';
        const q = pour.get();
        // another one while it still pours: the stream goes on
        const from = q < 1 ? Math.min(q, POUR_HITS) : 0;
        stream.set(15 + 12 * rise);
        pour.set(from);
        pour.set(withTiming(1, { duration: duration * (1 - from), easing: Easing.linear }));
        lv.set(withDelay(duration * (POUR_HITS - from), withSpring(to, motion.liquid)));
      });
      return;
    }
    if (drips && rise > 0) {
      drop.set(0);
      drop.set(withTiming(1, { duration: 1000, easing: Easing.linear }));
    }
    lv.set(withSpring(to, motion.liquid));
  }, [level, focused, reduceMotion, pours, drips, h, lv, pour, drop, stream, serving, poured]);

  /** the powder at this moment, over a surface that is still at rest */
  const powderOn = (s: Surface, now: Serving) => {
    'worklet';
    return { serving: now, t: poured.get(), surface: s, w, h };
  };

  const surface = useDerivedValue<Surface>(() => {
    const s: Surface = {
      time: t.get(),
      base: BLEED + h - h * lv.get(),
      lean: tilt.get() * h * 0.22,
      W,
      // the last drop has just landed when the next one starts to swell
      stir: drips
        ? 0.8 * Math.exp(-5 * drop.get()) * (drop.get() < 1 ? 1 : 0)
        : pourStir(pour.get()),
      x0: BLEED + w * (drips ? DROP_X : STREAM_X),
    };
    const now = serving.get();
    return now ? { ...s, ...powderPress(powderOn(s, now)) } : s;
  });

  const liquid = useDerivedValue(() => {
    const s = surface.get();
    const b = Skia.PathBuilder.Make();
    addBody(b, s, H);
    addBlobs(b, s, blobs, h * lv.get());
    if (pours === true) addStream(b, s, pour.get(), stream.get());
    if (drips) addDrop(b, s, drop.get());
    return b.detach();
  });

  const meniscus = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    addSurface(b, surface.get());
    return b.detach();
  });

  const powder = useMemo(
    () => (pours === 'powder' ? { shapes: scoopShapes(), colors: powderColors(c) } : null),
    [pours, c],
  );
  // the same picture all the while nothing pours, so nothing is recorded for it
  const nothing = useMemo(() => createPicture(() => undefined), []);
  const behind = useDerivedValue(() => {
    const now = serving.get();
    if (!now || !powder) return nothing;
    return createPicture((canvas) =>
      drawHeap(canvas, powder.shapes, powderOn(surface.get(), now), powder.colors),
    );
  });
  const falling = useDerivedValue(() => {
    const now = serving.get();
    if (!now || !powder) return nothing;
    return createPicture((canvas) =>
      drawScoop(canvas, powder.shapes, powderOn(surface.get(), now), powder.colors),
    );
  });

  // vertical gradient anchored to the resting surface line, so the sheen rides the level
  const sheenFrom = useDerivedValue(() => vec(0, BLEED + h - h * lv.get() - 6));
  const sheenTo = useDerivedValue(() => vec(0, BLEED + h - h * lv.get() + SHEEN_DEPTH));

  const canvas = (
    <Canvas style={{ position: 'absolute', left: -BLEED, top: -BLEED, width: W, height: H }}>
      {powder ? <Picture picture={behind} /> : null}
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
      {powder ? <Picture picture={falling} /> : null}
    </Canvas>
  );

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {w > 0 && float ? (
        <Floating float={float} w={w} h={h} surface={surface}>
          {canvas}
        </Floating>
      ) : null}
      {w > 0 && !float ? canvas : null}
    </View>
  );
}

const styles = StyleSheet.create({
  float: { position: 'absolute', top: 0 },
});
