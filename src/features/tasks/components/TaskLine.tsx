import { router } from 'expo-router';
import { Check, Trash } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { countdown } from '@/domain/tasks';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Row } from '@/ui/HairlineList';
import { PressableScale } from '@/ui/PressableScale';

import { taskSubtitle, toneOf } from '../format';
import type { TaskRow } from '../repo';

/** The round tick box of a task or a step. */
export function Tick({
  checked,
  label,
  onPress,
}: {
  checked: boolean;
  label: string;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <PressableScale
      haptic
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.tick}
    >
      <View style={[styles.box, { borderColor: c.ink }, checked && { backgroundColor: c.ink }]}>
        {checked ? <Check size={16} weight="bold" color={c.bg} /> : null}
      </View>
    </PressableScale>
  );
}

/** A small round mark in a category's colour. Decorative: the name is always beside it. */
export function ToneDot({ tone }: { tone: ReturnType<typeof toneOf> }) {
  const { c } = useTheme();
  return tone ? <View style={[styles.dot, { backgroundColor: c[tone] }]} /> : null;
}

/**
 * One task: tick on the left, tap to edit, swipe right to finish, swipe left to delete (when
 * `onDelete` is given). For lists inside the usual side padding.
 */
export function TaskLine({
  task,
  now,
  showDay,
  countdown: counts,
  onTick,
  onDelete,
}: {
  task: TaskRow;
  now: number;
  /** false when a heading already says the day */
  showDay?: boolean;
  /** by default only a deadline says how long is left */
  countdown?: boolean;
  onTick: (task: TaskRow) => void;
  onDelete?: (task: TaskRow) => void;
}) {
  const finished = task.completedAt !== null;
  const late = !finished && countdown(task, now)?.state === 'overdue';
  return (
    <View style={styles.line}>
      <Row
        before={
          <View style={styles.edge}>
            <Tick
              checked={finished}
              label={strings.tasks.tick(task.title)}
              onPress={() => onTick(task)}
            />
          </View>
        }
        title={task.title}
        subtitle={taskSubtitle(task, now, { day: showDay, countdown: counts }) || undefined}
        subtitleColor={late ? 'alertText' : 'ink2'}
        trailing={<ToneDot tone={toneOf(task.category)} />}
        onPress={() => router.push({ pathname: '/plan/task', params: { id: task.id } })}
        complete={
          finished
            ? undefined
            : { label: strings.tasks.tick(task.title), onComplete: () => onTick(task) }
        }
        actions={
          onDelete && [{ icon: Trash, label: strings.tasks.delete, onPress: () => onDelete(task) }]
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // out to the screen's edge, where the liquid comes from
  line: { marginLeft: -bento.side },
  edge: { paddingLeft: bento.side },
  tick: { width: 44, height: 48, justifyContent: 'center' },
  box: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 12, height: 12, borderRadius: 6, marginRight: space.xxs },
});
