import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { habitTarget, isDone, isDue } from '@/domain/habits';
import { attempt } from '@/features/fuel/attempt';
import { useSettings } from '@/features/settings/repo';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { DotGrid } from '@/ui/DotGrid';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { HairlineList } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';
import { useToday } from '@/utils/useToday';

import { type HabitRow as Habit, stepHabit, useHabits } from '../repo';
import { HabitRow } from './HabitRow';
import { Suggestions } from './Suggestions';

const s = strings.habits;
const DOTS_PER_ROW = 8;

/** Plan's habits: today's count as dots (the way in to all habits), then a row per habit due today. */
export function HabitsToday() {
  const today = useToday();
  const { habits, loaded } = useHabits();
  const { habitFreezes } = useSettings().settings;
  if (!loaded) return null;

  const active = habits.filter((h) => !h.archived);
  if (!active.length)
    return (
      <View style={styles.wrap}>
        <Text variant="label" color="ink2" accessibilityRole="header">
          {s.today}
        </Text>
        <EmptyState note={s.empty} onPress={() => router.push('/plan/habit-form')} />
        <Suggestions habits={habits} />
        {/* archived habits stay reachable */}
        {habits.length ? <AllHabits done={0} total={0} /> : null}
      </View>
    );

  // logged today counts as today's even off schedule, so it can still be undone
  const due = active
    .filter((h) => isDue(h, today) || h.values.has(today))
    .sort((a, b) => Number(b.isHabitOfWeek) - Number(a.isHabitOfWeek));
  const doneCount = due.filter((h) => isDone(h, today)).length;

  function step(h: Habit, by: number) {
    const target = habitTarget(h);
    const next = attempt(() => stepHabit(h.id, today, by, target));
    if (next !== undefined && by > 0 && next >= target) haptics.success();
  }

  return (
    <View style={styles.wrap}>
      <Text variant="label" color="ink2" accessibilityRole="header">
        {s.today}
      </Text>
      <AllHabits done={doneCount} total={due.length} />
      {due.length ? (
        <HairlineList>
          {due.map((h) => (
            <HabitRow
              key={h.id}
              habit={h}
              today={today}
              freezes={habitFreezes}
              onOpen={() => router.push({ pathname: '/plan/habit', params: { id: h.id } })}
              onStep={(by) => step(h, by)}
            />
          ))}
        </HairlineList>
      ) : (
        <Text color="ink2">{s.noneDue}</Text>
      )}
    </View>
  );
}

function AllHabits({ done, total }: { done: number; total: number }) {
  return (
    <BentoTile
      tone="habitTile"
      onPress={() => router.push('/plan/habits')}
      accessibilityLabel={total ? `${s.all}, ${s.doneOf(done, total)}` : s.all}
    >
      <View style={styles.tile}>
        <View style={styles.left}>
          <Text variant="label" color="onTile2">
            {s.all}
          </Text>
          {total ? <DotNumber value={`${done}/${total}`} size={34} color="onTile" /> : null}
        </View>
        {total ? (
          <DotGrid
            total={total}
            lit={done}
            columns={Math.min(total, DOTS_PER_ROW)}
            litColor="onTile"
          />
        ) : null}
      </View>
    </BentoTile>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs, marginTop: space.md },
  tile: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  left: { alignSelf: 'stretch', justifyContent: 'space-between' },
});
