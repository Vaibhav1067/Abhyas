import { CaretLeft, CaretRight, Snowflake } from 'phosphor-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isDone, monthGrid } from '@/domain/habits';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { addDays, type DayKey, parseDay } from '@/utils/dates';

import type { HabitRow } from '../repo';

const s = strings.habits;

type Props = {
  habit: HabitRow;
  today: DayKey;
  frozen: Set<DayKey>;
  selected: DayKey;
  onSelect: (day: DayKey) => void;
};

/** A month of the habit: filled = done, soft = partly, snowflake = frozen. Tap a day to pick it. */
export function MonthCalendar({ habit, today, frozen, selected, onSelect }: Props) {
  const { c } = useTheme();
  const [month, setMonth] = useState(selected);
  const cells = monthGrid(month);
  const first = `${month.slice(0, 7)}-01`;
  const isThisMonth = first.slice(0, 7) >= today.slice(0, 7);
  const date = parseDay(first);

  const caret = (dir: -1 | 1) => {
    const off = dir === 1 && isThisMonth;
    const Glyph = dir === 1 ? CaretRight : CaretLeft;
    return (
      <PressableScale
        haptic
        hitSlop={8}
        disabled={off}
        accessibilityLabel={dir === 1 ? s.nextMonth : s.prevMonth}
        accessibilityState={{ disabled: off }}
        onPress={() =>
          setMonth(dir === 1 ? addDays(first, 31).slice(0, 7) + '-01' : addDays(first, -1))
        }
        style={[styles.caret, off && styles.off]}
      >
        <Glyph size={22} weight="bold" color={c.ink} />
      </PressableScale>
    );
  };

  return (
    <View>
      <View style={styles.head}>
        {caret(-1)}
        <Text variant="verb" accessibilityLiveRegion="polite">
          {`${strings.fuel.months[date.getMonth()]} ${date.getFullYear()}`}
        </Text>
        {caret(1)}
      </View>
      <View style={styles.grid} importantForAccessibility="no-hide-descendants">
        {strings.split.weekdays.map((w) => (
          <View key={w} style={styles.cell}>
            <Text variant="caption" color="ink2">
              {w.slice(0, 1)}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.grid}>
        {cells.map((d, i) => {
          if (!d) return <View key={i} style={styles.cell} />;
          const done = isDone(habit, d);
          const partly = !done && (habit.values.get(d) ?? 0) > 0;
          const state = done ? 'done' : frozen.has(d) ? 'frozen' : partly ? 'partly' : 'none';
          return (
            <PressableScale
              key={d}
              haptic
              disabled={d > today}
              accessibilityLabel={`${dayLabel(d, today)}, ${s.dayStates[state]}`}
              accessibilityState={{ selected: d === selected, disabled: d > today }}
              onPress={() => onSelect(d)}
              style={[styles.cell, d > today && styles.off]}
            >
              <View
                style={[
                  styles.day,
                  done && { backgroundColor: c.ink },
                  partly && { backgroundColor: c.dotOff },
                  d === selected && { borderWidth: 2, borderColor: c.alert },
                ]}
              >
                {state === 'frozen' ? (
                  <Snowflake size={18} weight="bold" color={c.ink} />
                ) : (
                  <Text variant="caption" color={done ? 'bg' : 'ink'} tabular>
                    {Number(d.slice(8))}
                  </Text>
                )}
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xs,
  },
  caret: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // a hair under 1/7, so rounding never wraps Sunday onto the next row
  cell: { width: '14.28%', minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  day: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
