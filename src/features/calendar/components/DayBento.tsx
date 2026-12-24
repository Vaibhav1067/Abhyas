import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { bentoRows, type DayPart, type DayParts } from '@/domain/calendar';
import { useTheme } from '@/theme/ThemeProvider';
import { type ColorTokens, motion } from '@/theme/tokens';

import { PART_TONES } from '../look';

const GAP = 2;
/** a part that wasn't done is barely there */
const FAINT = 0.45;

type Props = {
  parts: DayParts;
  size: number;
  /** colour of the parts not done */
  off?: keyof ColorTokens;
  /** beside a line about one part: only that square is coloured, paler when it wasn't done */
  only?: DayPart;
};

/** A day as a tiny bento: one square per part it asked for, coloured when done. Decorative. */
export function DayBento({ parts, size, off = 'dotOff', only }: Props) {
  const { c } = useTheme();
  const radius = size / 5.2;
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      {bentoRows(parts).map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map((part) => {
            const lit = only ? part === only : !!parts[part];
            return (
              <View
                key={part}
                style={[
                  styles.square,
                  {
                    borderRadius: radius,
                    backgroundColor: c[lit ? PART_TONES[part] : off],
                    opacity: lit && parts[part] ? 1 : FAINT,
                  },
                ]}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Scale that jumps when `on` turns true; nothing happens when it already was. */
function usePop(on: boolean, to: number) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const was = useRef(on);
  useEffect(() => {
    if (on && !was.current && !reduceMotion) {
      scale.set(withSequence(withTiming(to, { duration: 120 }), withSpring(1, motion.spring)));
    }
    was.current = on;
  }, [on, to, reduceMotion, scale]);
  return useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
}

function LiveSquare({ part, done, radius }: { part: DayPart; done: boolean; radius: number }) {
  const { c } = useTheme();
  const pop = usePop(done, 1.45);
  return (
    <Animated.View
      style={[
        styles.square,
        { borderRadius: radius, backgroundColor: done ? c[PART_TONES[part]] : c.unlit },
        pop,
      ]}
    />
  );
}

/** Today's: a square jumps as it is filled, and the whole of it when it is the last. */
export function LiveBento({ parts, full, size }: { parts: DayParts; full: boolean; size: number }) {
  const pop = usePop(full, 1.25);
  return (
    <Animated.View style={[styles.box, { width: size, height: size }, pop]}>
      {bentoRows(parts).map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map((part) => (
            <LiveSquare key={part} part={part} done={!!parts[part]} radius={size / 5.2} />
          ))}
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { gap: GAP },
  row: { flex: 1, flexDirection: 'row', gap: GAP },
  square: { flex: 1, borderCurve: 'continuous' },
});
