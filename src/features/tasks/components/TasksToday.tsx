import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { compareTasks, countdown, doneView, nextExam, todayView } from '@/domain/tasks';
import { useNow } from '@/features/train/useNow';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoRow } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';
import { dayKey } from '@/utils/dates';

import { useTasks } from '../repo';
import { toggleTask } from '../useTaskActions';
import { CountdownTile, ExamTile } from './CountdownTile';
import { TaskLine } from './TaskLine';

const MAX_ROWS = 8;

/**
 * Plan's tasks: the exam and the next deadlines counting down, then what is late or due today.
 * A task ticked today stays in the list, ticked, so a slip is undone where it happened.
 */
export function TasksToday() {
  const now = useNow(30_000);
  const today = dayKey(now);
  const { tasks, loaded } = useTasks();

  const v = useMemo(() => {
    const exam = nextExam(tasks, now);
    const { overdue, today: due } = todayView(tasks, now);
    const deadlines = tasks
      .filter((t) => t.isDeadline && t.completedAt === null && t.id !== exam?.id)
      // a late one is a red line in the list below, never a big tile
      .filter((t) => countdown(t, now)?.state !== 'overdue')
      .sort(compareTasks)
      .slice(0, 3);
    const doneToday = doneView(tasks).filter((t) => dayKey(t.completedAt ?? 0) === today);
    return {
      exam,
      deadlines,
      // capped apart: a mis-tapped task must stay in sight, or it can't be unticked here
      rows: [...[...overdue, ...due].slice(0, MAX_ROWS), ...doneToday.slice(0, MAX_ROWS)],
      open: tasks.filter((t) => t.completedAt === null).length,
    };
  }, [tasks, now, today]);

  if (!loaded) return null;
  const [next, ...later] = v.deadlines;
  const add = () => router.push({ pathname: '/plan/task', params: { day: today } });

  return (
    <>
      {v.exam ? <ExamTile task={v.exam} now={now} /> : null}
      {next ? <CountdownTile task={next} now={now} look="next" /> : null}
      {later.length ? (
        <BentoRow>
          {later.map((t) => (
            <CountdownTile key={t.id} task={t} now={now} look="later" />
          ))}
        </BentoRow>
      ) : null}

      <Text variant="label" color="ink2" style={styles.section} accessibilityRole="header">
        {strings.tasks.dueToday}
      </Text>
      {v.rows.length ? null : <EmptyState note={strings.tasks.empty.today} onPress={add} />}
      <HairlineList>
        {[
          ...v.rows.map((t) => (
            <TaskLine
              key={t.id}
              task={t}
              now={now}
              showDay={t.dueDay !== today}
              onTick={toggleTask}
            />
          )),
          <Row
            key="all"
            title={strings.tasks.all}
            trailing={strings.tasks.open(v.open)}
            onPress={() => router.push('/plan/tasks')}
          />,
        ]}
      </HairlineList>
      <Button label={strings.tasks.add} tone="sessionTile" onTone="onSession" onPress={add} />
    </>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.md },
});
