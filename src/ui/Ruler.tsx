import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { landing, longMarkEvery, marks, valueAt, withStretch } from '@/domain/ruler';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { type ColorTokens, motion } from '@/theme/tokens';

/** px between two marks */
const GAP = 12;
const HEIGHT = 48;
/** ticks closer together than this blur into one long buzz */
const TICK_MS = 28;

type Props = {
  value: number;
  step: number;
  min: number;
  max: number;
  /** every mark the finger drags past */
  onPreview: (value: number) => void;
  /**
   * Let go: the value it glides to. Called at once, so nothing is lost if the screen moves on. False
   * when it could not be saved: the ruler goes back.
   */
  onChange: (value: number) => boolean;
  color?: keyof ColorTokens;
  markColor?: keyof ColorTokens;
  /** makes it adjustable by a screen reader; leave out next to a Stepper that already is */
  accessibilityLabel?: string;
  /** the value as spoken, "60 kg" */
  spoken?: string;
};

/**
 * A ruler to drag under a fixed needle: every mark is one step and one tick in the hand, a flick
 * carries on. The number itself is drawn by whoever uses it.
 */
export function Ruler({
  value,
  step,
  min,
  max,
  onPreview,
  onChange,
  color = 'ink',
  markColor = 'ink2',
  accessibilityLabel,
  spoken,
}: Props) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const { lo, hi } = marks(step, min, max);
  const every = longMarkEvery(step);
  const period = every * GAP;

  /** where the needle is, in steps */
  const place = useSharedValue(value / step);
  const from = useSharedValue(0);
  const held = useSharedValue(false);
  /** a finger moved it, so passing a mark is felt; a value from elsewhere glides in silence */
  const byHand = useSharedValue(false);
  /** the mark it stands on or glides to */
  const restsAt = useSharedValue(value / step);
  const tickedAt = useSharedValue(0);

  useEffect(() => {
    const to = value / step;
    if (restsAt.get() === to) return;
    restsAt.set(to);
    byHand.set(false);
    place.set(reduceMotion ? to : withSpring(to, motion.dial));
  }, [value, step, reduceMotion, place, byHand, restsAt]);

  function pass(mark: number, tick: boolean, dragging: boolean) {
    if (tick) haptics.selection();
    if (dragging) onPreview(valueAt(mark, step));
  }

  function rest(mark: number) {
    const next = valueAt(mark, step);
    onPreview(next);
    if (onChange(next)) return;
    const saved = value / step;
    restsAt.set(saved);
    byHand.set(false);
    place.set(reduceMotion ? saved : withSpring(saved, motion.dial));
  }

  useAnimatedReaction(
    () => Math.min(hi, Math.max(lo, Math.round(place.get()))),
    (mark, was) => {
      if (was === null || mark === was || !byHand.get()) return;
      const now = Date.now();
      const tick = now - tickedAt.get() >= TICK_MS;
      if (tick) tickedAt.set(now);
      scheduleOnRN(pass, mark, tick, held.get());
    },
  );

  const pan = Gesture.Pan()
    // clearly sideways, or it is the page scrolling
    .activeOffsetX([-6, 6])
    .failOffsetY([-14, 14])
    .onStart(() => {
      byHand.set(true);
      held.set(true);
      from.set(place.get());
    })
    .onUpdate((e) => {
      place.set(withStretch(from.get() - e.translationX / GAP, lo, hi));
    })
    // also when the system takes the touch away: it still comes to rest on a mark
    .onFinalize((e) => {
      if (!held.get()) return;
      held.set(false);
      const mark = landing(place.get(), -(e.velocityX ?? 0) / GAP, lo, hi);
      restsAt.set(mark);
      place.set(reduceMotion ? mark : withSpring(mark, motion.dial));
      scheduleOnRN(rest, mark);
    });

  // The marks repeat, so a strip one period too wide only ever slides by less than a period. Before
  // the first mark there is nothing: a window that starts there slides along, the strip inside it
  // held still against it.
  const start = useAnimatedStyle(() => {
    const x = Math.max(0, width / 2 - (place.get() - lo) * GAP - GAP / 2);
    return { transform: [{ translateX: x }] };
  });
  const strip = useAnimatedStyle(() => {
    const window = Math.max(0, width / 2 - (place.get() - lo) * GAP - GAP / 2);
    const x = width / 2 - place.get() * GAP;
    return { transform: [{ translateX: (((x % period) + period) % period) - period - window }] };
  });

  const count = width ? Math.ceil((width + period * 2) / GAP) : 0;
  const move = (by: 1 | -1) => {
    // from between two marks, the next one on that side
    const next = by > 0 ? Math.floor(value / step) + 1 : Math.ceil(value / step) - 1;
    const mark = Math.min(hi, Math.max(lo, next));
    if (valueAt(mark, step) === value) return;
    haptics.selection();
    onChange(valueAt(mark, step));
  };

  return (
    <GestureDetector gesture={pan}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={styles.box}
        {...(accessibilityLabel
          ? {
              accessible: true,
              accessibilityRole: 'adjustable' as const,
              accessibilityLabel,
              accessibilityValue: { text: spoken ?? String(value) },
              accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
              onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) =>
                move(e.nativeEvent.actionName === 'increment' ? 1 : -1),
            }
          : {
              accessibilityElementsHidden: true,
              importantForAccessibility: 'no-hide-descendants' as const,
            })}
      >
        <Animated.View style={[styles.window, start]}>
          <Animated.View style={[styles.strip, { width: count * GAP }, strip]}>
            <Svg width={count * GAP} height={HEIGHT}>
              {Array.from({ length: count }, (_, i) => {
                const long = i % every === 0;
                const half = long ? 13 : 7;
                return (
                  <Line
                    key={i}
                    x1={i * GAP}
                    x2={i * GAP}
                    y1={HEIGHT / 2 - half}
                    y2={HEIGHT / 2 + half}
                    stroke={c[markColor]}
                    strokeWidth={long ? 3 : 2}
                  />
                );
              })}
            </Svg>
          </Animated.View>
        </Animated.View>
        <View pointerEvents="none" style={[styles.needle, { backgroundColor: c[color] }]} />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  box: { height: HEIGHT, overflow: 'hidden', justifyContent: 'center' },
  window: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  strip: { position: 'absolute', left: 0, top: 0 },
  needle: {
    position: 'absolute',
    left: '50%',
    marginLeft: -3,
    width: 6,
    height: 42,
    borderRadius: 3,
  },
});
