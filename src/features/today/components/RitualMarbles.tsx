import { useEffect, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { type Box, dropIn, type Marbles, roll, settled } from '@/domain/marbles';
import { HABIT_ICONS, HABIT_MARKS, iconKey, toneKey } from '@/features/habits/look';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, maxFontScale, motion, type } from '@/theme/tokens';
import { useFocused, useIdleMotion } from '@/ui/useFocused';
import { useGravity } from '@/ui/useTilt';

export type RitualMarble = { id: string; icon: string | null; tone: string | null; done: boolean };

/** more than this is a ball pit; the label has the exact count */
const MOST = 24;
/** px/s up when a habit is done */
const HOP = 560;
/** change of gravity (g) that wakes marbles lying still */
const NUDGE = 0.04;

type Props = { marbles: RitualMarble[] };

/**
 * Today's habits as marbles in the tile: they drop in, roll to whichever side the phone leans, and
 * one that is done fills with its colour and hops; at the last one they all do. Decorative: the tile
 * says the count. Reduce motion: lying still.
 */
export function RitualMarbles({ marbles }: Props) {
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const shown = marbles.slice(0, MOST);
  const scale = Math.max(1, Math.min(PixelRatio.getFontScale(), maxFontScale));
  const top = bento.pad + type.label.lineHeight * scale + 3;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {w > 0 ? (
        // another number of them, or another tile: drop in anew
        <Rolling
          key={`${shown.length} ${w} ${h}`}
          marbles={shown}
          box={{ w, h, top, corner: bento.radius }}
        />
      ) : null}
    </View>
  );
}

function Rolling({ marbles, box }: Props & { box: Box }) {
  const reduceMotion = useReducedMotion();
  const focused = useFocused();
  const idle = useIdleMotion();
  const [start] = useState(() =>
    reduceMotion ? settled(marbles.length, box) : dropIn(marbles.length, box),
  );
  const sim = useSharedValue<Marbles>(start);
  const { x, y } = useGravity();
  const last = useSharedValue({ x: 0, y: 1 });

  const frames = useFrameCallback((f) => {
    // flat on a table or upside down they stay at the bottom, off the label
    const [gx, gy] = [x.get(), Math.max(0.15, y.get())];
    const was = last.get();
    const nudged = Math.abs(gx - was.x) + Math.abs(gy - was.y) > NUDGE;
    if (sim.get().still > 0.5 && !nudged) return;
    last.set({ x: gx, y: gy });
    const dt = Math.min(0.034, (f.timeSincePreviousFrame ?? 16) / 1000);
    sim.modify((m) => {
      'worklet';
      roll(m, box, gx, gy, dt);
      return m;
    });
  }, false);
  useEffect(() => {
    frames.setActive(idle);
  }, [frames, idle]);

  const seen = useRef(new Set(marbles.filter((m) => m.done).map((m) => m.id)));
  useEffect(() => {
    // done on another screen: hop when it can be seen
    if (!focused) return;
    const all = marbles.every((m) => m.done);
    const fresh = marbles.some((m) => m.done && !seen.current.has(m.id));
    const hops = marbles.flatMap((m, i) =>
      fresh && (all || (m.done && !seen.current.has(m.id))) ? [i] : [],
    );
    seen.current = new Set(marbles.filter((m) => m.done).map((m) => m.id));
    if (!hops.length || reduceMotion) return;
    sim.modify((m) => {
      'worklet';
      for (const i of hops) {
        m.vy[i] = -HOP + (i % 3) * 60;
        m.vx[i] += i % 2 ? 90 : -90;
      }
      m.still = 0;
      return m;
    });
  }, [marbles, focused, reduceMotion, sim]);

  return marbles.map((m, i) => <Marble key={m.id} marble={m} i={i} r={start.r} sim={sim} />);
}

type MarbleProps = { marble: RitualMarble; i: number; r: number; sim: SharedValue<Marbles> };

function Marble({ marble, i, r, sim }: MarbleProps) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const { done } = marble;
  const Glyph = HABIT_ICONS[iconKey(marble.icon)];
  const full = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    const to = done ? 1 : 0;
    full.set(reduceMotion ? to : withSpring(to, motion.spring));
  }, [done, reduceMotion, full]);

  const place = useAnimatedStyle(() => {
    const m = sim.get();
    return {
      transform: [
        { translateX: m.xs[i] - r },
        { translateY: m.ys[i] - r },
        { rotate: `${m.turn[i]}rad` },
      ],
    };
  });
  const fill = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(0, full.get()) }] }));
  const disc = { width: r * 2, height: r * 2, borderRadius: r };
  return (
    <Animated.View style={[styles.marble, disc, { backgroundColor: c.dotOff }, place]}>
      <Animated.View
        style={[styles.fill, disc, { backgroundColor: c[HABIT_MARKS[toneKey(marble.tone)]] }, fill]}
      />
      <Glyph size={r * 1.1} weight="bold" color={done ? c.onSticker : c.ink2} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  marble: {
    position: 'absolute',
    left: 0,
    top: 0,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: { position: 'absolute' },
});
