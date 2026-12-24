import { router } from 'expo-router';
import { Plus } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { habitStep, habitTarget } from '@/domain/habits';
import { attempt } from '@/features/fuel/attempt';
import { amountText, progressText } from '@/features/habits/format';
import { type HabitRow as Habit, stepHabit } from '@/features/habits/repo';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { HairlineList, Row } from '@/ui/HairlineList';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import type { DayKey } from '@/utils/dates';

import type { Board } from '../useTodayBoard';
import { SectionLabel } from './SectionLabel';

const s = strings.habits;

type LineProps = { habit: Habit; today: DayKey; onStep: () => void };

/** One habit still to do: its name, and one tap to do it. Streak and week are on its own page. */
function HabitLine({ habit, today, onStep }: LineProps) {
  const { c } = useTheme();
  const plain = habit.type === 'yes_no';
  const progress = progressText(habit, today);
  return (
    <View style={styles.row}>
      <PressableScale
        haptic
        onPress={() => router.push({ pathname: '/plan/habit', params: { id: habit.id } })}
        accessibilityLabel={[habit.name, progress].filter(Boolean).join(', ')}
        style={styles.name}
      >
        <Text numberOfLines={1} style={styles.shrink}>
          {habit.name}
        </Text>
        {/* a count that has not begun says nothing */}
        {!plain && habit.values.get(today) ? (
          <Text variant="caption" color="ink2" tabular>
            {progress}
          </Text>
        ) : null}
      </PressableScale>
      <PressableScale
        haptic
        accessibilityRole={plain ? 'checkbox' : 'button'}
        accessibilityState={plain ? { checked: false } : undefined}
        accessibilityLabel={
          plain ? s.tick(habit.name) : s.plus(habit.name, amountText(habit, habitStep(habit)))
        }
        onPress={onStep}
        style={styles.target}
      >
        <View style={[styles.tick, { borderColor: c.ink }]}>
          {plain ? null : <Plus size={16} weight="bold" color={c.ink} />}
        </View>
      </PressableScale>
    </View>
  );
}

type Props = {
  open: Board['rituals']['open'];
  today: DayKey;
  /** called with what was done and how to take it back */
  onDone: (message: string, undo: () => void) => void;
};

/**
 * The habits still to do. A done one leaves the list and fills its marble in the rituals tile.
 * Without any habits: the way to the first one.
 */
export function HabitsSection({ open, today, onDone }: Props) {
  function step(h: Habit) {
    const target = habitTarget(h);
    const by = habitStep(h);
    const was = h.values.get(today) ?? 0;
    const next = attempt(() => stepHabit(h.id, today, by, target));
    if (next === undefined) return;
    if (next >= target) haptics.success();
    onDone(
      next >= target ? s.done(h.name) : strings.today.habitStepped(h.name, amountText(h, by)),
      () => stepHabit(h.id, today, was - next, target),
    );
  }

  return (
    <>
      <SectionLabel>{strings.today.habits}</SectionLabel>
      <HairlineList>
        {open.length ? (
          open.map((h) => <HabitLine key={h.id} habit={h} today={today} onStep={() => step(h)} />)
        ) : (
          <Row icon={Plus} title={s.add} onPress={() => router.push('/plan/habit-form')} />
        )}
      </HairlineList>
    </>
  );
}

const TICK = 28;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  shrink: { flexShrink: 1 },
  target: { width: 56, height: 56, alignItems: 'flex-end', justifyContent: 'center' },
  tick: {
    width: TICK,
    height: TICK,
    borderRadius: TICK / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
