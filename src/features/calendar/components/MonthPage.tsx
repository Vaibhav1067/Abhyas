import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { type CalendarData, monthMarks, monthOf, type MonthKey, pageDays } from '@/domain/calendar';
import type { TaskRow } from '@/features/tasks/repo';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento } from '@/theme/tokens';
import { Text } from '@/ui/Text';
import type { DayKey } from '@/utils/dates';

import { LETTERS, page } from '../look';
import { DayCell, FaintDay } from './DayCell';

type Props = {
  month: MonthKey;
  data: CalendarData<TaskRow> | null;
  today: DayKey;
  /** null when it lies in another month */
  selected: DayKey | null;
  onSelect: (day: DayKey) => void;
};

/** One sheet of the calendar: weekday letters and six weeks. */
export const MonthPage = memo(function MonthPage({
  month,
  data,
  today,
  selected,
  onSelect,
}: Props) {
  const { c } = useTheme();
  const marks = useMemo(() => (data ? monthMarks(data, month) : null), [data, month]);
  const weeks = useMemo(() => {
    const days = pageDays(month);
    return Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  }, [month]);
  return (
    <View style={[styles.page, { backgroundColor: c.tile }]}>
      <View
        style={styles.row}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {strings.split.weekdays.map((w) => (
          <View key={w} style={styles.letter}>
            <Text variant="label" color="ink2" maxFontSizeMultiplier={1} style={styles.tight}>
              {w.slice(0, 1)}
            </Text>
          </View>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={styles.row}>
          {week.map((day) =>
            monthOf(day) === month ? (
              <DayCell
                key={day}
                day={day}
                mark={marks?.get(day)}
                today={today}
                selected={day === selected}
                onSelect={onSelect}
              />
            ) : (
              <FaintDay key={day} day={day} onSelect={onSelect} />
            ),
          )}
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  page: {
    height: page.height,
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    paddingTop: page.ring,
    paddingHorizontal: page.side,
  },
  row: { flexDirection: 'row' },
  letter: { flex: 1, height: LETTERS, alignItems: 'center' },
  tight: { letterSpacing: 0 },
});
