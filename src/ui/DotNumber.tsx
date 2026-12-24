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

import { useSpoken } from './spoken';

// scaled here, not by the system: from Android 14 large text grows less than the font scale says,
// and the roll distance has to match the drawn digits exactly
const scaled = (size: number) =>
  Math.max(size, DOT_MIN_SIZE) * Math.min(PixelRatio.getFontScale(), maxFontScale);

/** The width `text` takes up: keeps a number's room while its digits come and go. */
export const dotWidth = (text: string, size: number) =>
  // a digit or sign is 0.6 em wide, a point 0.24
  [...text].reduce((em, ch) => em + (ch === '.' || ch === ':' ? 0.24 : 0.6), 0) * scaled(size);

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
  const fontSize = scaled(size);
  const lineHeight = PixelRatio.roundToNearestPixel(fontSize * 1.08);
  const style = {
    fontFamily: font.dot,
    fontSize,
    lineHeight,
    color: c[color],
    // Doto's side bearings are wide; pull the digits together like a real dot-matrix display
    letterSpacing: -fontSize * 0.06,
  };
  const chars = String(value).split('');
  const spoken = useSpoken(accessibilityLabel ?? String(value));

  return (
    <View style={styles.row} {...spoken}>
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
                { height: lineHeight, width: px * 2.4, paddingBottom: fontSize * 0.2 },
                ch === ':' && { gap: fontSize * 0.28 },
              ]}
            >
              {ch === ':' && dot}
              {dot}
            </View>
          );
        }
        return /\d/.test(ch) ? (
          <Digit key={key} digit={Number(ch)} height={lineHeight} style={style} />
        ) : (
          <RNText key={key} style={style} allowFontScaling={false}>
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
          <RNText key={d} style={style} allowFontScaling={false}>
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
