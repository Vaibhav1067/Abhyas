import { DotsThree, Plus } from 'phosphor-react-native';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatSet, previousFor, type SetType } from '@/domain/lifting';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import type { SetRow as SetRowData, WorkoutExerciseView } from '../repo';
import { SetRow } from './SetRow';

type Props = {
  item: WorkoutExerciseView;
  previous: SetRowData[];
  onTick: (set: SetRowData) => void;
  onEdit: (set: SetRowData) => void;
  onCycleType: (set: SetRowData) => void;
  onAddSet: (weId: string) => void;
  /** opens its sheet, on the note when that was tapped */
  onMore: (weId: string, page?: 'note') => void;
  /** the running set stopwatch, if any */
  timer: { setId: string; startedAt: number } | null;
};

/** "W" for warm-ups, "D"/"F" for drop/failure, else the working set's number. */
export function setLabels(list: readonly { setType: SetType }[]): string[] {
  let n = 0;
  return list.map((s) => {
    if (s.setType === 'warmup') return strings.workout.setTypes.warmup;
    n++;
    return s.setType === 'normal' ? String(n) : strings.workout.setTypes[s.setType];
  });
}

/**
 * The live query hands out new row objects for every card after each write; comparing the contents
 * keeps one stepper tick from re-rendering the whole workout.
 */
const sameCard = (a: Props, b: Props) =>
  (Object.keys(a) as (keyof Props)[]).every(
    (k) => a[k] === b[k] || (k === 'item' && JSON.stringify(a.item) === JSON.stringify(b.item)),
  );

/** One exercise of the live workout: its name, its sets, add set. The rest is behind "more". */
export const ExerciseCard = memo(function ExerciseCard({
  item,
  previous,
  onTick,
  onEdit,
  onCycleType,
  onAddSet,
  onMore,
  timer,
}: Props) {
  const { c } = useTheme();
  const type = item.exercise.type;
  const labels = setLabels(item.sets);
  const kindIndex = (i: number) => {
    const warm = item.sets[i].setType === 'warmup';
    return item.sets.slice(0, i).filter((s) => (s.setType === 'warmup') === warm).length;
  };
  const w = strings.workout;
  return (
    <View style={[styles.card, { backgroundColor: c.tile }]}>
      <View style={styles.head}>
        <View style={styles.name}>
          {item.supersetGroup !== null ? (
            <Text variant="label" color="alertText">
              {strings.dayTemplate.supersetLabel(item.supersetGroup)}
            </Text>
          ) : null}
          <Text variant="verb" numberOfLines={2}>
            {item.exercise.name}
          </Text>
          {item.repMin !== null ? (
            <Text variant="caption" color="ink2">
              {strings.dayTemplate.repRange(item.repMin, item.repMax)}
            </Text>
          ) : null}
        </View>
        <PressableScale
          haptic
          accessibilityLabel={w.moreFor(item.exercise.name)}
          onPress={() => onMore(item.id)}
          style={styles.more}
        >
          <DotsThree size={26} weight="bold" color={c.ink2} />
        </PressableScale>
      </View>
      {item.note ? (
        <PressableScale
          accessibilityLabel={`${w.note}, ${item.note}`}
          onPress={() => onMore(item.id, 'note')}
          style={styles.note}
        >
          <Text variant="caption" color="ink2">
            {item.note}
          </Text>
        </PressableScale>
      ) : null}
      {item.sets.map((s, i) => {
        const prev = previousFor(previous, s.setType, kindIndex(i));
        return (
          <SetRow
            key={s.id}
            label={labels[i]}
            set={s}
            type={type}
            previous={prev ? formatSet(prev, type) : null}
            onTick={() => onTick(s)}
            onEdit={() => onEdit(s)}
            onCycleType={() => onCycleType(s)}
            timerStartedAt={timer?.setId === s.id ? timer.startedAt : null}
          />
        );
      })}
      <PressableScale
        haptic
        accessibilityLabel={`${w.addSet}, ${item.exercise.name}`}
        onPress={() => onAddSet(item.id)}
        style={styles.add}
      >
        <Plus size={16} weight="bold" color={c.ink2} />
        <Text color="ink2">{w.addSet}</Text>
      </PressableScale>
    </View>
  );
}, sameCard);

const styles = StyleSheet.create({
  card: {
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    gap: space.xxs,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start' },
  name: { flex: 1, gap: 2, paddingTop: space.xs },
  more: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  note: { minHeight: 44, justifyContent: 'center' },
  add: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
