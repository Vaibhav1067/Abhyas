import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { fireHeat } from '@/domain/ember';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, motion } from '@/theme/tokens';
import { useIdleClock } from '@/ui/useIdleClock';

import { FIRE } from '../fireShader';

/** a dot matrix flickers: more frames than this only cost battery */
const FPS = 15;

type Props = {
  days: number;
  /** right and bottom of the tile's label, px: the flames keep clear of it */
  label: { right: number; bottom: number };
};

/**
 * The streak as a fire of dots in the right half of its tile: embers without one, a little higher
 * every day, a blaze from a month on. A tap is a gust of wind. Decorative. Reduce motion: still.
 */
export function DotFire({ days, label }: Props) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const fire = useMemo(() => Skia.RuntimeEffect.Make(FIRE), []);
  const clock = useIdleClock(w > 0, FPS);

  const heat = useSharedValue(0);
  const flare = useSharedValue(0);
  useEffect(() => {
    heat.set(reduceMotion ? fireHeat(days) : withSpring(fireHeat(days), motion.liquid));
  }, [days, reduceMotion, heat]);

  const feel = () => haptics.tap();
  const gust = Gesture.Tap().onEnd(() => {
    flare.set(withSequence(withTiming(1, { duration: 120 }), withTiming(0, { duration: 1100 })));
    scheduleOnRN(feel);
  });

  const colors = useMemo(() => {
    const of = (color: string) => Array.from(Skia.Color(color));
    return { cTip: of(c.lava), cBody: of(c.fire), cCore: of(c.sticker), cOff: of(c.unlit) };
  }, [c]);
  const { right, bottom } = label;
  const uniforms = useDerivedValue(() => ({
    size: [w, h],
    time: 3 + clock.get(),
    heat: heat.get(),
    flare: flare.get(),
    label: [right, bottom],
    ...colors,
  }));

  return (
    <GestureDetector gesture={gust}>
      <View
        style={styles.box}
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        {fire && w > 0 ? (
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Fill>
              <Shader source={fire} uniforms={uniforms} />
            </Fill>
          </Canvas>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  // the tile itself does not clip: stickers hang over its edge
  box: { ...StyleSheet.absoluteFill, borderRadius: bento.radius, overflow: 'hidden' },
});
