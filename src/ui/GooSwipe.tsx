import { Blur, Canvas, ColorMatrix, Group, Paint, Path, Skia } from '@shopify/react-native-skia';
import { Check } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

/** the canvas is as tall as a one-line row and sits in the middle of a taller one */
const HEIGHT = 58;
const MID = HEIGHT / 2;
/** the canvas starts this far left of the edge, so the blur never thins the liquid there */
const BLEED = 24;
/** the finished button, the size of the swipe-left ones */
const BUTTON = 46;
/** Gaussian sigma; a neck thinner than ~1.35× this is cut, which is what makes it pinch off */
const GOO = 5;
/** as in LavaFill: everything above half-opacity becomes solid, the rest vanishes */
const THRESHOLD = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 20, -10];

function mix(k: number, from: number, to: number) {
  'worklet';
  return from + (to - from) * k;
}

type Props = {
  /** how far the row has slid right */
  translation: SharedValue<number>;
  /** how far it slides when fully open */
  width: number;
  /** past this, letting go completes */
  arm: number;
  /** the row crossed `arm` */
  onArm: () => void;
};

/**
 * What a row uncovers when swiped right: thick ink stretches out of the edge, its neck thins, and
 * at the point of no return it snaps off into a round tick button. Reduce motion: just the button.
 * Holds a canvas, so mount it only while its row is being swiped.
 */
export function GooSwipe({ translation, width, arm, onArm }: Props) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  /** 0 = hanging from the edge, 1 = a free button */
  const snap = useSharedValue(0);
  useAnimatedReaction(
    () => translation.get() > arm,
    (armed, was) => {
      if (armed === (was ?? false)) return;
      snap.set(withSpring(armed ? 1 : 0, motion.spring));
      if (armed) scheduleOnRN(onArm);
    },
  );

  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.panel, { width }]}
    >
      {reduceMotion ? (
        <View style={[styles.button, styles.still, { backgroundColor: c.cta }]}>
          <Check size={22} weight="bold" color={c.onCta} />
        </View>
      ) : (
        <Goo translation={translation} snap={snap} width={width} arm={arm} />
      )}
    </View>
  );
}

function Goo({
  translation,
  snap,
  width,
  arm,
}: Omit<Props, 'onArm'> & { snap: SharedValue<number> }) {
  const { c } = useTheme();

  const head = useDerivedValue(() => {
    const x = Math.max(translation.get(), 0);
    const s = snap.get();
    const stretch = Math.min(x / arm, 1);
    const r = mix(s, 8 + 10 * stretch, BUTTON / 2);
    // it follows the row until it lets go, and never slips under it
    const cx = Math.min(mix(s, x - r - 3, width / 2), x - r - 1);
    return { x, stretch, r, cx };
  });

  const liquid = useDerivedValue(() => {
    const { x, stretch, r, cx } = head.get();
    const b = Skia.PathBuilder.Make();
    if (x <= 0) return b.detach();
    /** how much still hangs from the edge; at 0 the neck and the pool have sprung back */
    const hold = Math.max(0, Math.min(1 - snap.get(), 1));

    // pulled long while it hangs, round once it is free
    const pull = stretch * hold;
    const rx = r * (1 + 0.12 * pull);
    const ry = r * (1 - 0.1 * pull);
    b.addOval(Skia.XYWHRect(BLEED + cx - rx, MID - ry, rx * 2, ry * 2));

    // the pool at the edge drains into the drop as it stretches
    const swell = Math.min(x / 16, 1) * hold;
    const poolX = 14 * swell;
    const poolY = (12 + 14 * (1 - stretch)) * swell;
    if (poolX > 0) {
      b.addOval(Skia.XYWHRect(BLEED - poolX, MID - poolY, poolX * 2, poolY * 2));
    }

    if (cx > 0 && hold > 0) {
      const from = poolY * 0.75;
      const to = r * 0.7 * hold;
      const waist = mix(stretch, 12, 3.7) * hold;
      // a quadratic passes through the middle at (from + 2·pinch + to) / 4
      const pinch = 2 * waist - (from + to) / 2;
      const end = BLEED + cx;
      const half = BLEED + cx / 2;
      // clockwise like the ovals: opposite windings would cut a hole where they overlap
      b.moveTo(BLEED, MID - from)
        .quadTo(half, MID - pinch, end, MID - to)
        .lineTo(end, MID + to)
        .quadTo(half, MID + pinch, BLEED, MID + from)
        .close();
    }
    return b.detach();
  });

  const tick = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(snap.get(), 1)),
    transform: [{ translateX: head.get().cx - BUTTON / 2 }, { scale: Math.max(0, snap.get()) }],
  }));

  return (
    <>
      <Canvas style={[styles.canvas, { width: width + BLEED }]}>
        <Group
          layer={
            <Paint>
              <Blur blur={GOO} />
              <ColorMatrix matrix={THRESHOLD} />
            </Paint>
          }
        >
          <Path path={liquid} color={c.cta} />
        </Group>
      </Canvas>
      <Animated.View style={[styles.button, tick]}>
        <Check size={22} weight="bold" color={c.onCta} />
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  panel: { justifyContent: 'center' },
  canvas: { position: 'absolute', left: -BLEED, top: '50%', marginTop: -MID, height: HEIGHT },
  button: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: BUTTON / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  still: { alignSelf: 'center' },
});
