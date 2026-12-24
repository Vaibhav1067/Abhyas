import { FlagCheckered } from 'phosphor-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';
import { MochiArt } from '@/ui/Mochi';

import type { WorkoutExerciseView } from '../repo';

const MOCHI = 34;
const FLAG = 18;
const RAIL = 6;
/** narrower than this (a long session clock in large type) there is no track left to run */
const MIN_WIDTH = 84;

/** The whole workout as a run to the flag: Mochi hops on with every set you log. */
export function WorkoutTrack({ exercises }: { exercises: readonly WorkoutExerciseView[] }) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const sets = exercises.flatMap((e) => e.sets);
  const total = sets.length;
  const done = sets.filter((s) => s.completed).length;
  const share = total ? done / total : 0;

  const at = useSharedValue(share);
  const hop = useSharedValue(0);
  useEffect(() => {
    if (at.get() === share) return;
    if (reduceMotion) return at.set(share);
    // back a step (an undone set) is a walk, not a hop
    if (share > at.get()) {
      hop.set(withSequence(withTiming(-9, { duration: 130 }), withSpring(0, motion.spring)));
    }
    at.set(withSpring(share, motion.spring));
  }, [share, reduceMotion, at, hop]);

  const run = Math.max(0, width - MOCHI);
  const mochi = useAnimatedStyle(() => ({
    transform: [{ translateX: at.get() * run }, { translateY: hop.get() }],
  }));
  // from under Mochi's feet to the end of the rail, where Mochi stops half a body short of it
  const fill = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - at.get()) * (MOCHI / 2 - width) }],
  }));

  return (
    <View
      accessible={total > 0}
      accessibilityLabel={strings.workout.workoutProgress(done, total)}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={styles.box}
    >
      {total && width >= MIN_WIDTH ? (
        <>
          <View style={[styles.rail, { backgroundColor: c.dotOff }]}>
            <Animated.View style={[styles.fill, { backgroundColor: c.lava }, fill]} />
          </View>
          {/* at the flag Mochi stands in front of it */}
          <View style={styles.flag}>
            <FlagCheckered size={FLAG} weight="bold" color={c.ink} />
          </View>
          <Animated.View style={[styles.mochi, mochi]}>
            <MochiArt pose={done === total ? 'sparkle' : 'flex'} size={MOCHI} />
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, height: 44 },
  rail: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 4,
    height: RAIL,
    borderRadius: RAIL / 2,
    overflow: 'hidden',
  },
  fill: { width: '100%', height: '100%', borderRadius: RAIL / 2 },
  flag: { position: 'absolute', right: 0, bottom: RAIL + 5 },
  // the drawing has air under the feet
  mochi: { position: 'absolute', left: 0, bottom: RAIL - 2, width: MOCHI, height: MOCHI },
});
