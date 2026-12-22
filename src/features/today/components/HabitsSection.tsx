import { router } from 'expo-router';
import { useState } from 'react';

import { habitTarget } from '@/domain/habits';
import { attempt } from '@/features/fuel/attempt';
import { HabitRow } from '@/features/habits/components/HabitRow';
import { type HabitRow as Habit, stepHabit } from '@/features/habits/repo';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { EmptyState } from '@/ui/EmptyState';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';
import type { DayKey } from '@/utils/dates';

import type { Board } from '../useTodayBoard';
import { SectionLabel } from './SectionLabel';

const t = strings.today;

/** Today's habits with real ticks; finished ones fold into "5 done", where a slip can be unticked. */
export function HabitsSection({
  rituals,
  today,
  freezes,
}: {
  rituals: Board['rituals'];
  today: DayKey;
  freezes: number;
}) {
  const [open, setOpen] = useState(false);
  const { rows, done, total, any } = rituals;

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
      freezes={freezes}
      onOpen={() => router.push({ pathname: '/plan/habit', params: { id: h.id } })}
      onStep={(by) => step(h, by)}
    />
  );

  return (
    <>
      <SectionLabel>{t.habits}</SectionLabel>
      {!any ? (
        <EmptyState note={strings.habits.empty} onPress={() => router.push('/plan/habit-form')} />
      ) : !total ? (
        <Text color="ink2">{strings.habits.noneDue}</Text>
      ) : (
        <HairlineList>
          {[
            ...rows.map(row),
            done.length ? (
              <Row
                key="done"
                title={t.habitsDone(done.length)}
                trailing={open ? t.hide : t.show}
                onPress={() => setOpen(!open)}
              />
            ) : null,
            ...(open ? done.map(row) : []),
          ]}
        </HairlineList>
      )}
    </>
  );
}
