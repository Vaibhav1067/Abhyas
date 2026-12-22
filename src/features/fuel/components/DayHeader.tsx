import { router } from 'expo-router';
import { CaretLeft, CaretRight, ChartBar } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { addDays, type DayKey, isoWeekday, parseDay } from '@/utils/dates';

/** "Today", "Yesterday", else "Wed 16 Dec". */
export function dayLabel(day: DayKey, today: DayKey): string {
  if (day === today) return strings.fuel.today;
  if (day === addDays(today, -1)) return strings.fuel.yesterday;
  const d = parseDay(day);
  return `${strings.split.weekdays[isoWeekday(day) - 1]} ${d.getDate()} ${strings.fuel.months[d.getMonth()]}`;
}

/** ‹ day › switcher (never past today) with the Fuel History button on the right (optional). */
export function DayHeader({
  day,
  today,
  onChange,
  history = true,
}: {
  day: DayKey;
  today: DayKey;
  onChange: (day: DayKey) => void;
  history?: boolean;
}) {
  const { c } = useTheme();
  const atToday = day >= today;
  return (
    <View style={styles.row}>
      <View style={styles.switcher}>
        <PressableScale
          haptic
          hitSlop={12}
          accessibilityLabel={strings.fuel.prevDay}
          onPress={() => onChange(addDays(day, -1))}
          style={styles.caret}
        >
          <CaretLeft size={22} weight="bold" color={c.ink} />
        </PressableScale>
        <Text variant="verb" style={styles.label} accessibilityLiveRegion="polite">
          {dayLabel(day, today)}
        </Text>
        <PressableScale
          haptic
          hitSlop={12}
          disabled={atToday}
          accessibilityLabel={strings.fuel.nextDay}
          accessibilityState={{ disabled: atToday }}
          onPress={() => onChange(addDays(day, 1))}
          style={[styles.caret, atToday && styles.off]}
        >
          <CaretRight size={22} weight="bold" color={c.ink} />
        </PressableScale>
      </View>
      {history ? (
        <PressableScale
          haptic
          hitSlop={12}
          accessibilityLabel={strings.fuel.history}
          onPress={() => router.push('/fuel/history')}
          style={[styles.history, { backgroundColor: c.tile }]}
        >
          <ChartBar size={22} weight="bold" color={c.ink} />
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switcher: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  caret: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
  label: { minWidth: 110, textAlign: 'center' },
  history: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
