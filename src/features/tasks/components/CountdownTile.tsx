import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { countdown } from '@/domain/tasks';
import { strings } from '@/strings';
import type { ColorTokens } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { DotNumber } from '@/ui/DotNumber';
import { Text } from '@/ui/Text';
import { dayKey } from '@/utils/dates';

import { countdownParts, countdownText, taskDayLabel } from '../format';
import type { TaskRow } from '../repo';

type Look = {
  tone: keyof ColorTokens;
  title: keyof ColorTokens;
  meta: keyof ColorTokens;
  number: keyof ColorTokens;
};
const LOOKS = {
  exam: { tone: 'inkTile', title: 'onInkTile', meta: 'onInkTile', number: 'streak' },
  next: { tone: 'sessionTile', title: 'onSession', meta: 'onSession2', number: 'onSession' },
  later: { tone: 'tile', title: 'onTile', meta: 'onTile2', number: 'onTile' },
} as const satisfies Record<string, Look>;

type Props = { task: TaskRow; now: number };

/** A deadline counting down in Doto. `later` sits in half a row; the others take a full one. */
export function CountdownTile({ task, now, look }: Props & { look: keyof typeof LOOKS }) {
  const c = countdown(task, now);
  if (!c || !task.dueDay) return null;
  const { value, unit } = countdownParts(c);
  const l = LOOKS[look];
  const wide = look !== 'later';
  const label =
    look === 'exam' ? strings.tasks.exam : (task.category?.name ?? strings.tasks.deadline);
  const due = [taskDayLabel(task.dueDay, dayKey(now)), task.dueTime].filter(Boolean).join(' · ');
  return (
    <BentoTile
      tone={l.tone}
      rows={2}
      onPress={() => router.push({ pathname: '/plan/task', params: { id: task.id } })}
      accessibilityLabel={`${label}: ${task.title}, ${countdownText(c)}, ${due}`}
    >
      <Text variant="label" color={l.meta} numberOfLines={1}>
        {wide ? `${label} · ${due}` : due}
      </Text>
      <Text variant="verb" color={l.title} numberOfLines={wide ? 1 : 2}>
        {task.title}
      </Text>
      <View style={styles.bottom}>
        <DotNumber value={value} size={wide ? 64 : 40} color={l.number} />
        <Text variant="label" color={l.meta}>
          {unit}
        </Text>
      </View>
    </BentoTile>
  );
}

/** Exam mode: the exam `nextExam` found (within 14 days). Also for the Today dashboard. */
export const ExamTile = (props: Props) => <CountdownTile {...props} look="exam" />;

const styles = StyleSheet.create({
  bottom: { marginTop: 'auto', flexDirection: 'row', alignItems: 'baseline', gap: 6 },
});
