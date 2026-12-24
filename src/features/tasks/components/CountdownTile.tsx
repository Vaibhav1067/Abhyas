import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { countdown } from '@/domain/tasks';
import { strings } from '@/strings';
import { BentoTile } from '@/ui/BentoTile';
import { DotNumber } from '@/ui/DotNumber';
import { Text } from '@/ui/Text';
import { dayKey } from '@/utils/dates';

import { countdownParts, countdownText, taskDayLabel } from '../format';
import type { TaskRow } from '../repo';

/** Exam mode on Today: the exam `nextExam` found (within 14 days), counting down in Doto. */
export function ExamTile({ task, now }: { task: TaskRow; now: number }) {
  const c = countdown(task, now);
  if (!c || !task.dueDay) return null;
  const { value, unit } = countdownParts(c);
  const label = strings.tasks.exam;
  const due = [taskDayLabel(task.dueDay, dayKey(now)), task.dueTime].filter(Boolean).join(' · ');
  return (
    <BentoTile
      tone="inkTile"
      rows={2}
      onPress={() => router.push({ pathname: '/plan/task', params: { id: task.id } })}
      accessibilityLabel={`${label}: ${task.title}, ${countdownText(c)}, ${due}`}
    >
      <Text variant="label" color="onInkTile" numberOfLines={1}>
        {`${label} · ${due}`}
      </Text>
      <Text variant="verb" color="onInkTile" numberOfLines={2}>
        {task.title}
      </Text>
      <View style={styles.bottom}>
        <DotNumber value={value} size={64} color="streak" />
        <Text variant="label" color="onInkTile">
          {unit}
        </Text>
      </View>
    </BentoTile>
  );
}

const styles = StyleSheet.create({
  bottom: { marginTop: 'auto', flexDirection: 'row', alignItems: 'baseline', gap: 6 },
});
