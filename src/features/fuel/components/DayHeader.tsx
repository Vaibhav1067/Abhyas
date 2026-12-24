import { CaretLeft, CaretRight } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { PressableScale } from '@/ui/PressableScale';
import { Headline, Text } from '@/ui/Text';
import { addDays, type DayKey, isoWeekday, parseDay } from '@/utils/dates';

/** "Today", "Yesterday", else "Wed 16 Dec". */
export function dayLabel(day: DayKey, today: DayKey): string {
  if (day === today) return strings.fuel.today;
  if (day === addDays(today, -1)) return strings.fuel.yesterday;
  const d = parseDay(day);
  return `${strings.split.weekdays[isoWeekday(day) - 1]} ${d.getDate()} ${strings.fuel.months[d.getMonth()]}`;
}

type Props = {
  day: DayKey;
  today: DayKey;
  onChange: (day: DayKey) => void;
};

function Step({ by, day, today, onChange }: Props & { by: 1 | -1 }) {
  const { c } = useTheme();
  const off = by > 0 && day >= today;
  const Caret = by > 0 ? CaretRight : CaretLeft;
  return (
    <PressableScale
      haptic
      hitSlop={8}
      disabled={off}
      accessibilityLabel={by > 0 ? strings.fuel.nextDay : strings.fuel.prevDay}
      accessibilityState={{ disabled: off }}
      onPress={() => onChange(addDays(day, by))}
      style={[styles.caret, off && styles.off]}
    >
      <Caret size={22} weight="bold" color={c.ink} />
    </PressableScale>
  );
}

/** ‹ day › switcher, never past today. */
export function DayHeader(props: Props) {
  return (
    <View style={styles.row}>
      <Step by={-1} {...props} />
      <Text variant="verb" style={styles.label} accessibilityLiveRegion="polite">
        {dayLabel(props.day, props.today)}
      </Text>
      <Step by={1} {...props} />
    </View>
  );
}

/** The day as a screen's headline, with the switcher at its right. */
export function DayTitle(props: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.title} accessibilityLiveRegion="polite">
        <Headline>{`${dayLabel(props.day, props.today)}.`}</Headline>
      </View>
      <Step by={-1} {...props} />
      <Step by={1} {...props} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  title: { flex: 1 },
  caret: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
  label: { minWidth: 110, textAlign: 'center' },
});
