import { Children, type ReactNode, useEffect } from 'react';
import { PixelRatio, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/theme/ThemeProvider';
import { bento, type ColorTokens, maxFontScale, motion } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { Spoken } from './spoken';
import { useIdleMotion } from './useFocused';

/** Height of a tile spanning `rows` grid rows (gaps included). Rows grow with the system font size. */
export const rowsHeight = (rows: number) =>
  rows * bento.row * Math.max(1, Math.min(PixelRatio.getFontScale(), maxFontScale)) +
  (rows - 1) * bento.gap;

type Props = {
  children?: ReactNode;
  /** fill colour token; neutral `tile` by default */
  tone?: keyof ColorTokens;
  /** grid rows spanned; width comes from the layout (flex: 1 or full row) */
  rows?: number;
  /** the one tile per screen that needs action next: a slow scale 1 → 1.02 */
  breathe?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  /** stickers hang over the edge, so clipping is opt-in (liquids need it) */
  clip?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** The base surface of every screen: one idea per tile, radius 22, press = spring 0.97 + impactLight. */
export function BentoTile({
  children,
  tone = 'tile',
  rows = 1,
  breathe,
  onPress,
  onLongPress,
  accessibilityLabel,
  clip,
  style,
}: Props) {
  const { c } = useTheme();
  const idle = useIdleMotion();
  const s = useSharedValue(1);
  useEffect(() => {
    if (!breathe || !idle) return;
    s.set(
      withRepeat(
        withTiming(1.02, { duration: motion.breatheMs / 2, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
    return () => {
      cancelAnimation(s);
      s.set(1);
    };
  }, [breathe, idle, s]);
  const breatheStyle = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));

  const surface = [
    styles.tile,
    { height: rowsHeight(rows), backgroundColor: c[tone] },
    clip && styles.clip,
  ];
  const body = onPress ? (
    <PressableScale
      haptic
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityLabel={accessibilityLabel}
      style={surface}
    >
      {children}
    </PressableScale>
  ) : (
    <View style={surface} accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}>
      <Spoken value={!!accessibilityLabel}>{children}</Spoken>
    </View>
  );

  return <Animated.View style={[breatheStyle, style]}>{body}</Animated.View>;
}

/** A row of the bento grid: children (tiles or BentoCols) share the width equally, gap 8. */
export function BentoRow({ children }: { children: ReactNode }) {
  return (
    <View style={styles.row}>
      {Children.map(children, (child) => (
        <View style={styles.cell}>{child}</View>
      ))}
    </View>
  );
}

/** Tiles stacked inside one column of a BentoRow, gap 8. */
export function BentoCol({ children }: { children: ReactNode }) {
  return <View style={styles.col}>{children}</View>;
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    padding: bento.pad,
  },
  clip: { overflow: 'hidden' },
  row: { flexDirection: 'row', gap: bento.gap },
  cell: { flex: 1 },
  col: { gap: bento.gap },
});
