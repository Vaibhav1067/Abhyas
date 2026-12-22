import { Minus, Plus } from 'phosphor-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

import { DotNumber } from './DotNumber';
import { PressableScale } from './PressableScale';
import { Spoken } from './spoken';
import { Text } from './Text';

type Props = {
  value: number;
  onChange: (next: number) => void;
  step?: number;
  min?: number;
  max?: number;
  /** unit label after the value, e.g. "KG" */
  unit?: string;
  format?: (n: number) => string;
  accessibilityLabel: string;
};

/** Repeat delay shrinks while held, like spinning a watch crown faster. */
const REPEAT_START_MS = 260;
const REPEAT_MIN_MS = 45;
const REPEAT_FACTOR = 0.82;

/** − value +: a "detent" selection haptic on every step; long-press accelerates; Doto value rolls. */
export function Stepper({
  value,
  onChange,
  step = 1,
  min = -Infinity,
  max = Infinity,
  unit,
  format = String,
  accessibilityLabel,
}: Props) {
  const { c } = useTheme();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // the held button reads the latest value, not the one captured when the press began
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);

  function stop() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }
  // never leave a repeat timer running after unmount
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function nudge(dir: 1 | -1): boolean {
    const next = Math.min(max, Math.max(min, latest.current + dir * step));
    if (next === latest.current) return false;
    latest.current = next;
    onChange(next);
    haptics.selection();
    return true;
  }

  function hold(dir: 1 | -1) {
    let delay = REPEAT_START_MS;
    const tick = () => {
      if (!nudge(dir)) return stop();
      delay = Math.max(REPEAT_MIN_MS, delay * REPEAT_FACTOR);
      timer.current = setTimeout(tick, delay);
    };
    tick();
  }

  const button = (dir: 1 | -1) => (
    <PressableScale
      accessibilityLabel={(dir > 0 ? strings.a11y.increase : strings.a11y.decrease)(
        accessibilityLabel,
      )}
      accessibilityState={{ disabled: dir > 0 ? value >= max : value <= min }}
      hitSlop={8}
      onPress={() => nudge(dir)}
      onLongPress={() => hold(dir)}
      delayLongPress={350}
      onPressOut={stop}
      style={[styles.btn, { backgroundColor: dir > 0 ? c.cta : c.dotOff }]}
    >
      {dir > 0 ? (
        <Plus size={22} weight="bold" color={c.onCta} />
      ) : (
        <Minus size={22} weight="bold" color={c.ink} />
      )}
    </PressableScale>
  );

  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: `${format(value)}${unit ? ` ${unit}` : ''}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      {button(-1)}
      <View style={styles.value}>
        <Spoken value>
          <DotNumber value={format(value)} size={36} />
        </Spoken>
        {unit ? (
          <Text variant="label" color="ink2">
            {unit}
          </Text>
        ) : null}
      </View>
      {button(1)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  btn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  value: {
    minWidth: 88,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 6,
  },
});
