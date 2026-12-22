import type { ReactNode } from 'react';
import { type StyleProp, StyleSheet, Switch, View, type ViewStyle } from 'react-native';

import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** radio inside a Segmented, checkbox in a multi-select, button for an action */
  role?: 'radio' | 'checkbox' | 'button';
  /** when the visible label alone isn't enough for a screen reader */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** A small selectable tile: ink when selected, neutral tile when not. */
export function Chip({
  label,
  selected,
  onPress,
  role = 'checkbox',
  accessibilityLabel = label,
  style,
}: ChipProps) {
  const { c } = useTheme();
  return (
    <PressableScale
      haptic
      accessibilityRole={role}
      accessibilityState={
        role === 'button' ? undefined : role === 'radio' ? { selected } : { checked: selected }
      }
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? c.ink : c.tile }, style]}
    >
      <Text variant="verb" color={selected ? 'bg' : 'ink'} numberOfLines={2} style={styles.label}>
        {label}
      </Text>
    </PressableScale>
  );
}

/** Wrapping row of chips (multi-select, presets). */
export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.wrap}>{children}</View>;
}

type SegmentedProps<T extends string> = {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  labels: Record<T, string>;
  accessibilityLabel: string;
};

/** One-of-n choice as equal chips in a row (theme, schedule mode). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  labels,
  accessibilityLabel,
}: SegmentedProps<T>) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => (
        <Chip
          key={o}
          role="radio"
          label={labels[o]}
          selected={o === value}
          onPress={() => onChange(o)}
          style={styles.segment}
        />
      ))}
    </View>
  );
}

/** A themed on/off switch with a selection haptic. */
export function Toggle({
  value,
  onChange,
  accessibilityLabel,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  accessibilityLabel: string;
}) {
  const { c } = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={(v) => {
        haptics.selection();
        onChange(v);
      }}
      accessibilityLabel={accessibilityLabel}
      trackColor={{ false: c.dotOff, true: c.cta }}
      // onBar is the light-on-dark pair in both themes, so the thumb shows on the ink/red track
      thumbColor={value ? c.onBar : c.ink2}
      ios_backgroundColor={c.dotOff}
    />
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: 16,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { textAlign: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  row: { flexDirection: 'row', gap: space.xs },
  segment: { flex: 1, paddingHorizontal: space.xs },
});
