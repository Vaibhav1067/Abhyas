import { useEffect, useRef, useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, type ColorTokens, motion, space } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

type Props = {
  label: string;
  /** shown while held */
  holdingLabel: string;
  /** the hold went all the way */
  onHold: () => void;
  /** a screen reader's double-tap, which can't hold: ask first, then do the same */
  onAccessiblePress: () => void;
  holdMs?: number;
  tone?: keyof ColorTokens;
  onTone?: keyof ColorTokens;
  /** the colour that fills the button while held */
  fill?: keyof ColorTokens;
  onFill?: keyof ColorTokens;
  style?: StyleProp<ViewStyle>;
};

/**
 * Press and hold to confirm: the button fills left to right and lets go if you do. It stands in
 * for an "are you sure?" pop-up, so a plain tap does nothing.
 */
export function HoldButton({
  label,
  holdingLabel,
  onHold,
  onAccessiblePress,
  holdMs = 900,
  tone = 'sessionTile',
  onTone = 'onSession',
  fill = 'lava',
  onFill = 'onLava',
  style,
}: Props) {
  const { c } = useTheme();
  const [holding, setHolding] = useState(false);
  const [width, setWidth] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quiet = useRef<(() => void) | null>(null);
  const level = useSharedValue(0);
  // the label sits over both colours while the fill passes, so it is drawn twice and the top copy
  // is clipped to the filled part
  const filled = useAnimatedStyle(() => ({ width: Math.max(0, level.get()) * width }));

  function stop() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    quiet.current?.();
  }
  useEffect(() => stop, []);

  function start() {
    stop();
    setHolding(true);
    quiet.current = haptics.charge(holdMs);
    level.set(
      withTiming(1, {
        duration: holdMs,
        easing: Easing.linear,
        // it shows how long is left to hold: a jump to full would look finished
        reduceMotion: ReduceMotion.Never,
      }),
    );
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      level.set(0);
      haptics.thud();
      onHold();
    }, holdMs);
  }

  function release() {
    if (!timer.current) return;
    stop();
    setHolding(false);
    level.set(withSpring(0, motion.liquid));
  }

  const text = holding ? holdingLabel : label;
  return (
    <PressableScale
      accessibilityLabel={label}
      accessibilityHint={strings.a11y.holdHint}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate') onAccessiblePress();
      }}
      onPressIn={start}
      onPressOut={release}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.button, { backgroundColor: c[tone] }, style]}
    >
      <Text variant="verb" color={onTone} numberOfLines={1}>
        {text}
      </Text>
      <Animated.View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={[styles.fill, { backgroundColor: c[fill] }, filled]}
      >
        <View style={[styles.over, { width }]}>
          <Text variant="verb" color={onFill} numberOfLines={1}>
            {text}
          </Text>
        </View>
      </Animated.View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 60,
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    overflow: 'hidden',
    paddingHorizontal: space.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  over: {
    height: '100%',
    paddingHorizontal: space.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
