import { useEffect, useState } from 'react';
import { type StyleProp, StyleSheet, Text as RNText, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { font, maxFontScale, motion } from '@/theme/tokens';

import { useSpoken } from './spoken';
import { useFocused } from './useFocused';

type Props = {
  label: string;
  /** paper: yellow note in Marker; cutout: a circle with Rubik Mono One caps */
  variant?: 'paper' | 'cutout';
  /** resting tilt in degrees */
  tilt?: number;
  /** slap on when mounted (with a success haptic); false = already stuck there */
  slap?: boolean;
  /** delay before the slap, ms, so it lands after the screen settles */
  delay?: number;
  /** cut-out diameter */
  size?: number;
  /** a new best has a feel of its own */
  feel?: 'success' | 'record';
  style?: StyleProp<ViewStyle>;
};

/** A reward badge. Earned ones slap on: scale 0 → 1.25 → 1 with a spring and a success haptic. */
export function Sticker({
  label,
  variant = 'paper',
  tilt = -8,
  slap: slapIt = true,
  delay = 400,
  size = 72,
  feel = 'success',
  style,
}: Props) {
  const { c, name } = useTheme();
  const reduceMotion = useReducedMotion();
  const spoken = useSpoken(label);
  // earned behind another screen: already stuck when you get here, and no haptic out of nowhere
  const [seen] = useState(useFocused());
  const slap = slapIt && seen;
  const s = useSharedValue(slap ? 0 : 1);
  const r = useSharedValue(slap && !reduceMotion ? tilt - 14 : tilt);

  useEffect(() => {
    if (!slap) return;
    const t = setTimeout(haptics[feel], delay + 120);
    if (reduceMotion) {
      s.set(withDelay(delay, withTiming(1, { duration: 150 })));
    } else {
      s.set(
        withDelay(
          delay,
          withSequence(
            withTiming(1.25, { duration: 130, easing: Easing.out(Easing.quad) }),
            withSpring(1, motion.spring),
          ),
        ),
      );
      r.set(withDelay(delay, withSpring(tilt, motion.spring)));
    }
    return () => clearTimeout(t);
  }, [slap, delay, tilt, feel, reduceMotion, s, r]);

  const anim = useAnimatedStyle(() =>
    reduceMotion
      ? { opacity: s.get(), transform: [{ rotate: `${tilt}deg` }] }
      : { transform: [{ scale: s.get() }, { rotate: `${r.get()}deg` }] },
  );

  const cutout = variant === 'cutout';
  return (
    <Animated.View
      {...spoken}
      style={[
        cutout
          ? [
              styles.cutout,
              { width: size, height: size, borderRadius: size / 2, backgroundColor: c.cutout },
            ]
          : [styles.paper, { backgroundColor: c.sticker }],
        // DESIGN.md: only stickers get a hard offset shadow, and never in Night
        name === 'paper' && styles.shadow,
        anim,
        style,
      ]}
    >
      <RNText
        maxFontSizeMultiplier={maxFontScale}
        style={[
          cutout ? styles.cutoutText : styles.paperText,
          { color: cutout ? c.onCutout : c.onSticker },
        ]}
      >
        {cutout ? label.toUpperCase() : label}
      </RNText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  paper: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start' },
  shadow: { boxShadow: '2px 2px 0px rgba(0,0,0,0.15)' },
  paperText: { fontFamily: font.marker, fontSize: 15, lineHeight: 21 },
  cutout: { alignItems: 'center', justifyContent: 'center', padding: 8 },
  cutoutText: { fontFamily: font.cutout, fontSize: 10, lineHeight: 13, textAlign: 'center' },
});
