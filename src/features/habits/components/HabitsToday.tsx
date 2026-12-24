import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { habitTarget, isDone, isDue } from '@/domain/habits';
import { attempt } from '@/features/fuel/attempt';
import { SectionHead } from '@/features/plan/components/SectionHead';
import { useSettings } from '@/features/settings/repo';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';
import { useToday } from '@/utils/useToday';

import { type HabitRow as Habit, stepHabit, useHabits } from '../repo';
import { HabitRow } from './HabitRow';
import { Suggestions } from './Suggestions';

const s = strings.habits;

/** Plan's habits: the ones still to do. Finished ones fold into one line, where a slip is undone. */
export function HabitsToday() {
  const today = useToday();
  const { habits, loaded } = useHabits();
  const { habitFreezes } = useSettings().settings;
  const [showDone, setShowDone] = useState(false);
  if (!loaded) return null;

  const all = { label: s.all, onPress: () => router.push('/plan/habits') };
  const active = habits.filter((h) => !h.archived);
  if (!active.length)
    return (
      <View style={styles.wrap}>
        <SectionHead
          title={strings.plan.habits}
          // archived habits stay reachable
          link={
            habits.length ? all : { label: s.add, onPress: () => router.push('/plan/habit-form') }
          }
        />
        <Suggestions habits={habits} />
      </View>
    );

  // logged today counts as today's even off schedule, so it can still be undone
  const due = active
    .filter((h) => isDue(h, today) || h.values.has(today))
    .sort((a, b) => Number(b.isHabitOfWeek) - Number(a.isHabitOfWeek));
  const open = due.filter((h) => !isDone(h, today));
  const done = due.filter((h) => isDone(h, today));

  function step(h: Habit, by: number) {
    const target = habitTarget(h);
    const next = attempt(() => stepHabit(h.id, today, by, target));
    if (next !== undefined && by > 0 && next >= target) haptics.success();
  }
  const row = (h: Habit) => (
    <HabitRow
      key={h.id}
      habit={h}
      today={today}
      freezes={habitFreezes}
      onOpen={() => router.push({ pathname: '/plan/habit', params: { id: h.id } })}
      onStep={(by) => step(h, by)}
    />
  );

  return (
    <View style={styles.wrap}>
      <SectionHead title={strings.plan.habits} link={all} />
      {due.length ? (
        <HairlineList>
          {[
            ...open.map(row),
            done.length ? (
              <Row
                key="done"
                title={s.doneCount(done.length)}
                trailing={showDone ? s.hide : s.show}
                onPress={() => setShowDone(!showDone)}
              />
            ) : null,
            ...(showDone ? done.map(row) : []),
          ]}
        </HairlineList>
      ) : (
        <Text color="ink2">{s.noneDue}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.section, gap: space.xxs },
});
