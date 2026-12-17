import { useEffect } from 'react';
import { PixelRatio, StyleSheet, Text as RNText, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/theme/ThemeProvider';
import { type ColorTokens, DOT_MIN_SIZE, font, maxFontScale, motion } from '@/theme/tokens';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

type Props = {
  value: number | string;
  /** px; clamped to ≥ 22 because Doto is illegible smaller */
  size?: number;
  color?: keyof ColorTokens;
  accessibilityLabel?: string;
};

/** Doto dot-matrix numerals; each digit rolls like an odometer on a spring when the value changes. */
export function DotNumber({ value, size = 40, color = 'ink', accessibilityLabel }: Props) {
  const { c } = useTheme();
  const fontSize = Math.max(size, DOT_MIN_SIZE);
  // RN scales text with the system font scale, so the roll distance must scale too
  const lineHeight = Math.round(fontSize * 1.08);
  const rollHeight = lineHeight * Math.min(PixelRatio.getFontScale(), maxFontScale);
  const style = {
    fontFamily: font.dot,
    fontSize,
    lineHeight,
    color: c[color],
    // Doto's side bearings are wide; pull the digits together like a real dot-matrix display
    letterSpacing: -fontSize * 0.06,
  };
  const chars = String(value).split('');

  return (
    <View style={styles.row} accessible accessibilityLabel={accessibilityLabel ?? String(value)}>
      {chars.map((ch, i) => {
        // key from the right so the ones column keeps its identity when the length changes
        const key = chars.length - i;
        if (ch === '.' || ch === ':') {
          // Doto's own full stop and colon are 5-pixel pluses that read as "1+8": draw square pixels
          const px = Math.round(fontSize * 0.1);
          const dot = <View style={{ width: px, height: px, backgroundColor: c[color] }} />;
          return (
            <View
              key={key}
              style={[
                styles.point,
                { height: rollHeight, width: px * 2.4, paddingBottom: fontSize * 0.2 },
                ch === ':' && { gap: fontSize * 0.28 },
              ]}
            >
              {ch === ':' && dot}
              {dot}
            </View>
          );
        }
        return /\d/.test(ch) ? (
          <Digit key={key} digit={Number(ch)} height={rollHeight} style={style} />
        ) : (
          <RNText key={key} style={style} maxFontSizeMultiplier={maxFontScale}>
            {ch}
          </RNText>
        );
      })}
    </View>
  );
}

function Digit({ digit, height, style }: { digit: number; height: number; style: object }) {
  const reduceMotion = useReducedMotion();
  const y = useSharedValue(-digit * height);
  useEffect(() => {
    const to = -digit * height;
    // reduce motion: a quick cut instead of a roll
    y.set(reduceMotion ? withTiming(to, { duration: 0 }) : withSpring(to, motion.spring));
  }, [digit, height, reduceMotion, y]);
  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));

  return (
    <View style={{ height, overflow: 'hidden' }}>
      <Animated.View style={roll}>
        {DIGITS.map((d) => (
          <RNText key={d} style={style} maxFontSizeMultiplier={maxFontScale}>
            {d}
          </RNText>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  point: { justifyContent: 'flex-end', alignItems: 'center' },
});
