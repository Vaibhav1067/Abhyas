import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/theme/ThemeProvider';
import type { ColorTokens } from '@/theme/tokens';

import { useSpoken } from './spoken';

type Props = {
  total: number;
  lit: number;
  /** dots per row; one row by default */
  columns?: number;
  /** dot diameter, px */
  size?: number;
  gap?: number;
  litColor?: keyof ColorTokens;
  offColor?: keyof ColorTokens;
  accessibilityLabel?: string;
};

/** The newest lit dot flashes the red signal once, then settles to its lit colour. */
function Flash({ size }: { size: number }) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const o = useSharedValue(reduceMotion ? 0 : 1);
  useEffect(() => {
    if (!reduceMotion) o.set(withDelay(350, withTiming(0, { duration: 700 })));
  }, [o, reduceMotion]);
  const fade = useAnimatedStyle(() => ({ opacity: o.get() }));
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: c.alert }, fade]}
    />
  );
}

/** N dots that light up one by one: rituals 4/8, a week of habits, DSA camps. */
export function DotGrid({
  total,
  lit,
  columns = total,
  size = 14,
  gap = 6,
  litColor = 'ink',
  offColor = 'dotOff',
  accessibilityLabel,
}: Props) {
  const { c } = useTheme();
  const spoken = useSpoken(accessibilityLabel ?? `${lit} of ${total}`, 'image');
  return (
    <View style={[styles.grid, { gap, width: columns * size + (columns - 1) * gap }]} {...spoken}>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: i < lit ? c[litColor] : c[offColor],
          }}
        >
          {/* keyed by `lit` so a newly lit dot flashes again */}
          {i === lit - 1 ? <Flash key={lit} size={size} /> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap' } });
