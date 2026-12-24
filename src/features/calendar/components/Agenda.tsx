import { type Href, router } from 'expo-router';
import { Plus } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import {
  type CalendarData,
  type DayPart,
  type DayParts,
  dayParts,
  dayRecord,
  dayTasks,
  plannedOn,
} from '@/domain/calendar';
import { EXAM_CATEGORY_ID } from '@/domain/tasks';
import { SectionHead } from '@/features/plan/components/SectionHead';
import { TaskLine } from '@/features/tasks/components/TaskLine';
import { taskDayLabel } from '@/features/tasks/format';
import type { TaskRow } from '@/features/tasks/repo';
import { toggleTask } from '@/features/tasks/useTaskActions';
import { useNow } from '@/features/train/useNow';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';
import type { DayKey } from '@/utils/dates';

import { awayText } from '../format';
import { DayBento } from './DayBento';

const s = strings.plan;

const isExam = (t: TaskRow) => t.categoryId === EXAM_CATEGORY_ID;

type Line = { key: string; part: DayPart; title: string; value: string; to: Href };

/** What a day was made of, a line per part that has something to tell. */
function lines(data: CalendarData<TaskRow>, day: DayKey): Line[] {
  const past = day < data.today;
  const { sessions, protein, solves, habits } = dayRecord(data, day);
  const plan = past || sessions.length ? null : plannedOn(data, day);
  const out: Line[] = sessions.map((w) => ({
    key: w.id,
    part: 'workout',
    title: w.name ?? strings.history.free,
    value: strings.focus.minutes(w.minutes),
    to: { pathname: '/train/detail', params: { id: w.id } },
  }));
  if (plan) {
    out.push({
      key: plan.id,
      part: 'workout',
      title: plan.name,
      value: s.planned,
      to:
        day === data.today
          ? { pathname: '/train/start', params: { dayId: plan.id } }
          : { pathname: '/train/day', params: { id: plan.id } },
    });
  }
  // today's own numbers live on Today, and its habits are right below
  if (!past) return out;
  if (protein) {
    out.push({
      key: 'protein',
      part: 'protein',
      title: s.protein,
      value: s.grams(protein.grams, protein.goal),
      to: '/fuel/history',
    });
  }
  if (solves.length) {
    out.push({
      key: 'dsa',
      part: 'dsa',
      title: solves.map((x) => x.title).join(', '),
      value: s.solved(solves.length),
      to:
        solves.length === 1
          ? { pathname: '/code/log', params: { id: solves[0].logId } }
          : '/code/logs',
    });
  }
  if (habits) {
    out.push({
      key: 'habits',
      part: 'habits',
      title: s.habits,
      value: s.of(habits.done, habits.of),
      to: '/plan/habits',
    });
  }
  return out;
}

/** The picked day in a few lines: what was done, or what is due and planned. */
export function Agenda({ data, day }: { data: CalendarData<TaskRow>; day: DayKey }) {
  const now = useNow(30_000);
  const { today, modules } = data;
  const { list, next } = modules.deadlines
    ? dayTasks(data.tasks, day, today, now)
    : { list: [], next: [] };
  const made = lines(data, day);
  // a coming day has no parts yet: its workout stands alone
  const parts: DayParts = day > today ? { workout: false } : dayParts(data, day);
  const past = day < today;

  const taskLine = (task: TaskRow, showDay: boolean, countdown?: boolean) => (
    <TaskLine
      key={task.id}
      task={task}
      now={now}
      showDay={showDay}
      countdown={countdown}
      onTick={toggleTask}
    />
  );
  const empty = past ? s.nothingLogged : modules.deadlines ? s.nothingDue : null;

  return (
    <View style={styles.wrap}>
      <SectionHead
        title={taskDayLabel(day, today)}
        note={awayText(day, today)}
        link={
          modules.deadlines
            ? { label: s.allTasks, onPress: () => router.push('/plan/tasks') }
            : undefined
        }
      >
        {modules.deadlines && !past ? (
          <Button
            variant="circle"
            icon={Plus}
            size={44}
            label={strings.tasks.add}
            onPress={() => router.push({ pathname: '/plan/task', params: { day } })}
          />
        ) : null}
      </SectionHead>
      <Animated.View key={day} entering={FadeIn.duration(160)}>
        {list.length || made.length ? (
          <HairlineList>
            {[
              ...list.map((t) =>
                day === today
                  ? taskLine(t, t.dueDay !== today)
                  : // the head already says how far off the day is
                    taskLine(t, false, past ? undefined : false),
              ),
              ...made.map((x) => (
                <Row
                  key={x.key}
                  leading={
                    <View style={styles.leading}>
                      <DayBento
                        parts={{ ...parts, [x.part]: parts[x.part] ?? false }}
                        only={x.part}
                        size={24}
                      />
                    </View>
                  }
                  title={x.title}
                  trailing={x.value}
                  onPress={() => router.push(x.to)}
                />
              )),
            ]}
          </HairlineList>
        ) : empty ? (
          <Text color="ink2">{empty}</Text>
        ) : null}
        {next.length ? (
          <>
            <Text variant="label" color="ink2" accessibilityRole="header" style={styles.next}>
              {s.next}
            </Text>
            <HairlineList>
              {next.map((t) => taskLine(t, true, isExam(t) || undefined))}
            </HairlineList>
          </>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.md, gap: space.xxs },
  // lines up with the tick of a task and the title beside it
  leading: { width: 36 },
  next: { marginTop: space.sm },
});
