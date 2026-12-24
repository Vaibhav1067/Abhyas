import { Canvas, createPicture, Picture } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import { foldAt, LET_GO } from '@/domain/calendar';
import { useTheme } from '@/theme/ThemeProvider';

import { drawRoll, ROLL_HEIGHT, ROLL_MID, ROLL_PAD, ROLL_R } from '../drawRoll';
import { LIFT } from '../useTurn';
import { page } from '../look';

/** as thin as it is when the page begins to curl */
const YOUNG_R = 6;
/** shares of a turn: it is there at once, and out of sight a little before the end */
const HERE = 0.04;
const GONE = 0.97;
const FADE = 0.09;
/** how much of its thickness the tilt may use: the page is cut straight, behind the roll */
const TILT = 0.6;

/**
 * The curled-up part of the page that is turning, on its fold. Drawn once: a turn only moves, tilts
 * and thickens the view, in the same frame as the page is cut, so the two never come apart.
 */
export function PageRoll({ pos, width }: { pos: SharedValue<number>; width: number }) {
  const { c } = useTheme();
  const picture = useMemo(
    () =>
      createPicture((canvas) => drawRoll(canvas, width, c), {
        width: width + ROLL_PAD * 2,
        height: ROLL_HEIGHT,
      }),
    [width, c],
  );
  const style = useAnimatedStyle(() => {
    const p = pos.get() - Math.floor(pos.get());
    const wound = Math.min(1, p / LET_GO);
    const r = Math.sqrt(YOUNG_R ** 2 + (ROLL_R ** 2 - YOUNG_R ** 2) * wound);
    return {
      opacity: Math.min(1, p / HERE) * Math.max(0, Math.min(1, (GONE - p) / FADE)),
      transform: [
        { translateY: foldAt(p, page.height, LIFT) - ROLL_MID },
        { rotate: `${-Math.atan((TILT * r) / (width / 2))}rad` },
        { scaleY: r / ROLL_R },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.roll, { width: width + ROLL_PAD * 2 }, style]}
    >
      <Canvas style={styles.canvas}>
        <Picture picture={picture} />
      </Canvas>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  roll: {
    position: 'absolute',
    top: 0,
    left: -ROLL_PAD,
    height: ROLL_HEIGHT,
    transformOrigin: ['50%', ROLL_MID, 0],
  },
  canvas: { flex: 1 },
});
