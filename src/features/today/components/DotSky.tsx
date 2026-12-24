import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef } from 'react';
import { type LayoutRectangle, StyleSheet } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  Easing,
  type SharedValue,
  useAnimatedReaction,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { arc, moonPhase, skyAt, SUN_HOURS } from '@/domain/sky';
import { haptics } from '@/services/haptics';
import type { Weather } from '@/services/weatherService';
import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';
import { useIdleClock } from '@/ui/useIdleClock';

import { SKY, SKY_TEXTS } from '../skyShader';

/** px of sky below the horizon, where it fades out */
const BELOW = 76;
/** Stars blink and clouds drift slowly: few frames look the same and cost little. Rain needs more. */
const FPS = 12;
const RAIN_FPS = 24;
/** hours the sky runs through to now when Today first opens */
const LAPSE = 5;
/** the sun keeps to the gap between the title and the day score: share of the width it rises and sets at */
const EAST = 0.3;
const WEST = 0.62;

const hourOf = (ms: number) => {
  const d = new Date(ms);
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
};

/** Pull the sky sideways and the day runs on or back, an hour a tick; let go and it is now again. */
export function useSkyPull(width: number) {
  const pull = useSharedValue(0);
  const held = useSharedValue(false);
  const from = useSharedValue(0);
  const tick = () => haptics.selection();
  useAnimatedReaction(
    () => Math.round(pull.get()),
    (hour, was) => {
      if (held.get() && was !== null && hour !== was) scheduleOnRN(tick);
    },
  );
  const gesture = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-14, 14])
    .onStart(() => {
      held.set(true);
      from.set(pull.get());
    })
    .onUpdate((e) => {
      pull.set(from.get() + (e.translationX / Math.max(1, width)) * 24);
    })
    .onFinalize(() => {
      held.set(false);
      pull.set(withSpring(0, motion.climb));
    });
  return { pull, gesture };
}

type Props = {
  now: number;
  /** clouds, rain, snow and the true sunrise, when weather is on */
  weather: Weather | null;
  width: number;
  /** px of sky above the title's baseline, where the sun sets */
  horizon: number;
  /** pieces of text the dots keep away from, in the sky's own px */
  texts: SharedValue<LayoutRectangle[]>;
  /** hours the finger has moved the day */
  pull: SharedValue<number>;
};

/**
 * The sky outside as a field of dots: sun and moon where they stand now, the moon's real phase,
 * stars, weather. Decorative. Reduce motion: a still of this minute.
 */
export function DotSky({ now, weather, width, horizon, texts, pull }: Props) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const sky = useMemo(() => Skia.RuntimeEffect.Make(SKY), []);
  const height = horizon + BELOW;
  const kind = weather?.sky ?? 'clear';
  const sun = weather?.sun ?? SUN_HOURS;

  // where the sky was last sent: always onward, so midnight and a phone that slept run forward
  const sent = useRef(hourOf(now) - LAPSE);
  const hour = useSharedValue(hourOf(now) - (reduceMotion ? 0 : LAPSE));
  useEffect(() => {
    let to = hourOf(now);
    while (to < sent.current) to += 24;
    const ran = to - sent.current;
    sent.current = to;
    const lapse = { duration: Math.min(2600, 400 + ran * 450), easing: Easing.out(Easing.cubic) };
    hour.set(reduceMotion ? to : withTiming(to, lapse));
  }, [now, reduceMotion, hour]);

  const clock = useIdleClock(true, kind === 'rain' ? RAIN_FPS : FPS);
  const phase = moonPhase(now);

  const still = useMemo(() => {
    const of = (color: string) => Array.from(Skia.Color(color));
    // on a dark screen a stronger dot is a brighter one, on a light one a bigger one
    const glows = Skia.Color(c.bg)[0] < 0.5;
    return {
      glows: glows ? 1 : 0,
      quiet: glows ? 0.1 : 0.55,
      cSun: of(c.skySun),
      cLow: of(c.skyLow),
      cDusk: of(c.skyDusk),
      cDay: of(c.skyDay),
      cNight: of(c.skyNight),
      cMoon: of(c.skyMoon),
      cStar: of(c.skyStar),
      cCloud: of(c.skyCloud),
      cRain: of(c.skyRain),
    };
  }, [c]);

  const uniforms = useDerivedValue(() => {
    const s = skyAt(hour.get() + pull.get(), sun);
    const place = (along: number) => [
      width * (EAST + (WEST - EAST) * along),
      horizon - (horizon - 58) * arc(along),
    ];
    const rects = texts.get().slice(0, SKY_TEXTS);
    const flat: number[] = [];
    for (let i = 0; i < SKY_TEXTS; i++) {
      const r = rects[i];
      flat.push(r?.x ?? 0, r?.y ?? 0, r?.width ?? 0, r?.height ?? 0);
    }
    return {
      size: [width, height],
      time: clock.get(),
      sun: place(s.sun),
      moon: place(s.moon),
      day: s.day,
      low: s.low,
      phase,
      clouds: { clear: 0, cloudy: 0.85, rain: 1, snow: 0.6 }[kind],
      rain: kind === 'rain' ? 1 : 0,
      snow: kind === 'snow' ? 1 : 0,
      texts: flat,
      ...still,
    };
  });

  if (!sky) return null;
  return (
    <Canvas style={[styles.sky, { width, height }]} pointerEvents="none">
      <Fill>
        <Shader source={sky} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}

const styles = StyleSheet.create({ sky: { position: 'absolute', left: 0, top: 0 } });
