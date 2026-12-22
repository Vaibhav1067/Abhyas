import { router, useLocalSearchParams } from 'expo-router';
import { Snowflake } from 'phosphor-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { habitHeat, habitStats, habitStep, isDone, MAX_HABIT_TARGET } from '@/domain/habits';
import { done } from '@/features/fuel/attempt';
import { dayLabel } from '@/features/fuel/components/DayHeader';
import { BackHeader, Section } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { Heatmap } from '@/ui/Heatmap';
import { Screen } from '@/ui/Screen';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';
import type { DayKey } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { HabitIcon } from './components/HabitIcon';
import { MonthCalendar } from './components/MonthCalendar';
import { scheduleText, streakText, unitOf } from './format';
import { type HabitRow, logHabit, setHabitArchived, useHabit } from './repo';

const s = strings.habits;
/** as many 14 px columns as fit beside nothing else on a 360 px screen */
const HEAT_WEEKS = 20;

/** Sets the picked day. Remounted per day: the stepper runs on its own value, ahead of the db. */
function DayEditor({ habit, day }: { habit: HabitRow; day: DayKey }) {
  const [value, setValue] = useState(habit.values.get(day) ?? 0);
  if (habit.type === 'yes_no') {
    const on = isDone(habit, day);
    return (
      <Button
        label={on ? s.clearDay : s.markDone}
        tone={on ? 'tile' : 'habitTile'}
        onTone={on ? 'ink' : 'onTile'}
        onPress={() => done(() => logHabit(habit.id, day, on ? 0 : 1))}
      />
    );
  }
  return (
    <Stepper
      value={value}
      min={0}
      max={MAX_HABIT_TARGET[habit.type]}
      step={habit.type === 'duration' ? 1 : habitStep(habit)}
      unit={unitOf(habit)}
      accessibilityLabel={habit.name}
      onChange={(v) => {
        if (done(() => logHabit(habit.id, day, v))) setValue(v);
      }}
    />
  );
}

function Detail({ habit }: { habit: HabitRow }) {
  const { c } = useTheme();
  const today = useToday();
  const { habitFreezes } = useSettings().settings;
  const [picked, setDay] = useState<DayKey | null>(null);
  const day = picked ?? today;
  const { current, best, frozen, held, completion } = habitStats(habit, today, habitFreezes);
  const heat = habitHeat(habit, today, HEAT_WEEKS);
  const stats = [
    { label: s.current, value: current, spoken: streakText(habit, current) },
    { label: s.best, value: best, spoken: streakText(habit, best) },
  ];

  return (
    <View style={styles.wrap}>
      <View style={styles.meta}>
        <HabitIcon icon={habit.icon} tone={habit.tone} />
        <View style={styles.flex}>
          <Text color="ink2">{scheduleText(habit)}</Text>
          {habit.isHabitOfWeek && !habit.archived ? (
            <Text variant="caption" color="ink2">
              {s.ofTheWeek}
            </Text>
          ) : null}
        </View>
      </View>
      {habit.archived ? <Text color="ink2">{s.archivedNote}</Text> : null}

      <BentoRow>
        {stats.map((x, i) => (
          <BentoTile
            key={x.label}
            rows={2}
            tone={i === 0 ? 'inkTile' : 'tile'}
            accessibilityLabel={`${x.label}, ${x.spoken}`}
          >
            <View style={styles.between}>
              <Text variant="label" color={i === 0 ? 'onInkTile' : 'onTile2'}>
                {x.label}
              </Text>
              {i === 0 && held ? <Snowflake size={16} weight="bold" color={c.onInkTile} /> : null}
            </View>
            <View style={styles.bottom}>
              <DotNumber value={x.value} size={38} color={i === 0 ? 'streak' : 'onTile'} />
              <Text variant="caption" color={i === 0 ? 'onInkTile' : 'onTile2'}>
                {x.spoken.replace(/^\d+ /, '')}
              </Text>
            </View>
          </BentoTile>
        ))}
        <BentoTile
          tone="habitTile"
          rows={2}
          accessibilityLabel={`${s.completion}, ${completion === null ? s.noPercent : s.percent(completion)}`}
        >
          <Text variant="label" color="onTile2">
            {s.completion}
          </Text>
          <View style={styles.bottom}>
            <DotNumber value={completion ?? 0} size={38} color="onTile" />
            <Text variant="caption" color="onTile2">
              {completion === null ? s.noPercent : s.percentSign}
            </Text>
          </View>
        </BentoTile>
      </BentoRow>
      <Text variant="caption" color="ink2">
        {held ? `${s.held} ` : ''}
        {s.freezeNote(habitFreezes)}
      </Text>

      <BentoTile rows={2}>
        <Text variant="label" color="onTile2">
          {s.heat(HEAT_WEEKS)}
        </Text>
        <View style={styles.bottom}>
          <Heatmap
            levels={heat}
            accessibilityLabel={s.heatLabel(HEAT_WEEKS, heat.filter((n) => n > 0).length)}
          />
        </View>
      </BentoTile>

      <Section label={s.calendar} note={s.calendarNote}>
        <MonthCalendar
          habit={habit}
          today={today}
          frozen={frozen}
          selected={day}
          onSelect={setDay}
        />
        <Text variant="verb" accessibilityLiveRegion="polite">
          {dayLabel(day, today)}
          {frozen.has(day) ? ` · ${s.frozen}` : ''}
        </Text>
        <DayEditor key={`${day} ${habit.type}`} habit={habit} day={day} />
      </Section>

      <View style={styles.actions}>
        <Button
          label={s.edit}
          tone="tile"
          onTone="ink"
          onPress={() => router.push({ pathname: '/plan/habit-form', params: { id: habit.id } })}
        />
        <Button
          label={habit.archived ? s.restore : s.archive}
          tone="tile"
          onTone="ink"
          onPress={() => done(() => setHabitArchived(habit.id, !habit.archived))}
        />
      </View>
    </View>
  );
}

/** One habit (?id=): streaks, completion, heatmap, a calendar to fix past days, edit and archive. */
export function HabitScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { habit, loaded } = useHabit(id);
  return (
    <Screen>
      <BackHeader title={habit ? `${habit.name}.` : s.title} />
      {habit ? (
        <Detail key={habit.id} habit={habit} />
      ) : loaded ? (
        <EmptyState note={s.gone} onPress={() => router.replace('/plan/habits')} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  bottom: { marginTop: 'auto' },
  actions: { gap: space.xs, marginTop: space.md },
});
