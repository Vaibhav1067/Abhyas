import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { countdown } from '@/domain/tasks';
import { ExamTile } from '@/features/tasks/components/CountdownTile';
import { countdownParts, countdownText, taskDayLabel } from '@/features/tasks/format';
import type { TaskRow } from '@/features/tasks/repo';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { HairlineList } from '@/ui/HairlineList';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import type { DayKey } from '@/utils/dates';

import type { Board } from '../useTodayBoard';
import { SectionLabel } from './SectionLabel';

/** One task with its countdown in Doto on the left; only the late ones are red. */
function AheadRow({ task, now, today }: { task: TaskRow; now: number; today: DayKey }) {
  const c = countdown(task, now);
  if (!c || !task.dueDay) return null;
  const { value, unit } = countdownParts(c);
  const late = c.state === 'overdue';
  const about = [taskDayLabel(task.dueDay, today), task.dueTime, task.category?.name]
    .filter(Boolean)
    .join(' · ');
  return (
    <PressableScale
      haptic
      onPress={() => router.push({ pathname: '/plan/task', params: { id: task.id } })}
      accessibilityLabel={`${task.title}, ${countdownText(c)}, ${about}`}
      style={styles.row}
    >
      <View style={styles.countdown}>
        {/* due today with no time: the words say it, a big 0 would not */}
        {c.days === 0 && c.minutes === null ? null : (
          <DotNumber value={value} size={32} color={late ? 'alert' : 'ink'} />
        )}
        <Text variant="label" color={late ? 'alertText' : 'ink2'}>
          {unit}
        </Text>
      </View>
      <View style={styles.text}>
        <Text numberOfLines={1}>{task.title}</Text>
        <Text variant="caption" color="ink2" numberOfLines={1}>
          {about}
        </Text>
      </View>
    </PressableScale>
  );
}

/** What's ahead: an exam within two weeks as a tile, then the next three dated tasks. */
export function AheadSection({
  ahead,
  now,
  today,
}: {
  ahead: Board['ahead'];
  now: number;
  today: DayKey;
}) {
  const { exam, next } = ahead;
  return (
    <>
      <SectionLabel>{strings.today.ahead}</SectionLabel>
      {exam ? <ExamTile task={exam} now={now} /> : null}
      {next.length ? (
        <HairlineList>
          {next.map((task) => (
            <AheadRow key={task.id} task={task} now={now} today={today} />
          ))}
        </HairlineList>
      ) : exam ? null : (
        <EmptyState
          note={strings.tasks.empty.upcoming}
          onPress={() => router.push({ pathname: '/plan/task', params: { day: today } })}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  countdown: { width: 76, alignItems: 'flex-start', paddingVertical: 6 },
  text: { flex: 1, gap: 1 },
});
