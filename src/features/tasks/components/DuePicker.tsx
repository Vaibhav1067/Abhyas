import { StyleSheet, View } from 'react-native';

import { minuteOfDay } from '@/domain/tasks';
import { formatMinutes } from '@/domain/settings';
import { TimeStepper, ToggleLine } from '@/features/settings/components/NotificationsEditor';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Chip, ChipRow } from '@/ui/Choice';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';
import { addDays, type DayKey, daysBetween } from '@/utils/dates';

import { taskDayLabel } from '../format';

const s = strings.tasks;
const DEFAULT_TIME = '17:00';
const QUICK = [
  { label: s.today, days: 0 },
  { label: s.tomorrow, days: 1 },
  { label: s.nextWeek, days: 7 },
];

type Due = { dueDay: DayKey | null; dueTime: string | null };

/** Due day (quick chips, then a day-by-day stepper; hold it to run) and an optional time. */
export function DuePicker({
  dueDay,
  dueTime,
  today,
  onChange,
}: Due & { today: DayKey; onChange: (due: Due) => void }) {
  return (
    <View style={styles.wrap}>
      <View accessibilityRole="radiogroup" accessibilityLabel={s.due}>
        <ChipRow>
          <Chip
            role="radio"
            label={s.noDate}
            selected={dueDay === null}
            // a time means nothing without its day
            onPress={() => onChange({ dueDay: null, dueTime: null })}
          />
          {QUICK.map(({ label, days }) => (
            <Chip
              key={days}
              role="radio"
              label={label}
              selected={dueDay === addDays(today, days)}
              onPress={() => onChange({ dueDay: addDays(today, days), dueTime })}
            />
          ))}
        </ChipRow>
      </View>
      {dueDay ? (
        <>
          <Text variant="verb" accessibilityLiveRegion="polite">
            {taskDayLabel(dueDay, today)}
          </Text>
          <Stepper
            value={daysBetween(today, dueDay)}
            onChange={(n) => onChange({ dueDay: addDays(today, n), dueTime })}
            unit={s.daysAway}
            accessibilityLabel={s.due}
          />
          <ToggleLine
            label={s.time}
            value={dueTime !== null}
            onChange={(on) => onChange({ dueDay, dueTime: on ? DEFAULT_TIME : null })}
          />
          {dueTime !== null ? (
            <TimeStepper
              label={s.time}
              value={minuteOfDay(dueTime)}
              onChange={(min) => onChange({ dueDay, dueTime: formatMinutes(min) })}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
});
