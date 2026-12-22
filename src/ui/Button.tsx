import { ArrowRight, type Icon } from 'phosphor-react-native';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { bento, type ColorTokens, space } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

type Props = {
  /** the verb; for the circle it is the accessibility label */
  label: string;
  onPress?: () => void;
  /** circle: the CTA circle with an arrow · tile: a full-width module-colour tile with an 800 verb */
  variant?: 'circle' | 'tile';
  /** tile fill (tile variant) */
  tone?: keyof ColorTokens;
  /** text on the tile fill */
  onTone?: keyof ColorTokens;
  /** circle glyph, → by default */
  icon?: Icon;
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Primary actions. No pill-shaped text buttons (DESIGN.md). */
export function Button({
  label,
  onPress,
  variant = 'tile',
  tone = 'ink',
  onTone = 'bg',
  icon: Glyph = ArrowRight,
  size = 52,
  disabled,
  style,
}: Props) {
  const { c } = useTheme();
  if (variant === 'circle') {
    return (
      <PressableScale
        haptic
        onPress={onPress}
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        hitSlop={8}
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: c.cta },
          disabled && styles.disabled,
          style,
        ]}
      >
        <Glyph size={size * 0.42} weight="bold" color={c.onCta} />
      </PressableScale>
    );
  }
  return (
    <PressableScale
      haptic
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.tile, { backgroundColor: c[tone] }, disabled && styles.disabled, style]}
    >
      <Text variant="verb" color={onTone} style={styles.label}>
        {label}
      </Text>
      <ArrowRight size={20} weight="bold" color={c[onTone]} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  tile: {
    minHeight: 60,
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    paddingHorizontal: 18,
    paddingVertical: space.xs,
    gap: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: { flexShrink: 1 },
  disabled: { opacity: 0.4 },
});
