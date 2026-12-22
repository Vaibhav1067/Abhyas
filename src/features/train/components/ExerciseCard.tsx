import {
  ArrowDown,
  ArrowsClockwise,
  ArrowUp,
  Fire,
  Lightning,
  Plus,
  Trash,
  type Icon,
} from 'phosphor-react-native';
import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatSet, previousFor, type SetType } from '@/domain/lifting';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Field } from '@/ui/Field';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import type { SetRow as SetRowData, WorkoutExerciseView } from '../repo';
import { SetHeader, SetRow } from './SetRow';

export type CardAction = 'replace' | 'up' | 'down' | 'remove' | 'warmups' | 'quick';

type Props = {
  item: WorkoutExerciseView;
  previous: SetRowData[];
  /** shown on the first barbell lift: add the warm-up ramp */
  canWarmUp: boolean;
  /** ends of the list: nothing to move past */
  first: boolean;
  last: boolean;
  onTick: (set: SetRowData) => void;
  onEdit: (set: SetRowData) => void;
  onCycleType: (set: SetRowData) => void;
  onAddSet: (weId: string) => void;
  onAction: (item: WorkoutExerciseView, action: CardAction) => void;
  onNote: (weId: string, note: string) => void;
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

/** One exercise of the live workout: its sets, add set, note and a row of small actions. */
export const ExerciseCard = memo(function ExerciseCard({
  item,
  previous,
  canWarmUp,
  first,
  last,
  onTick,
  onEdit,
  onCycleType,
  onAddSet,
  onAction,
  onNote,
  timer,
}: Props) {
  const { c } = useTheme();
  const [note, setNote] = useState(item.note ?? '');
  const type = item.exercise.type;
  const labels = setLabels(item.sets);
  const timed = type === 'duration' || type === 'distance_duration';
  const kindIndex = (i: number) => {
    const warm = item.sets[i].setType === 'warmup';
    return item.sets.slice(0, i).filter((s) => (s.setType === 'warmup') === warm).length;
  };
  const w = strings.workout;
  const actions: [CardAction, Icon, string][] = [
    ...(canWarmUp ? [['warmups', Fire, w.warmups] as [CardAction, Icon, string]] : []),
    ...(item.exercise.type === 'weight_reps' || item.exercise.type === 'bodyweight_reps'
      ? [['quick', Lightning, w.quick] as [CardAction, Icon, string]]
      : []),
    ['replace', ArrowsClockwise, w.replace],
    ['up', ArrowUp, w.moveUp],
    ['down', ArrowDown, w.moveDown],
    ['remove', Trash, w.remove],
  ];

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
        {actions.map(([key, Glyph, label]) => (
          <PressableScale
            key={key}
            haptic
            disabled={(key === 'up' && first) || (key === 'down' && last)}
            accessibilityLabel={`${label}, ${item.exercise.name}`}
            onPress={() => onAction(item, key)}
            style={[
              styles.icon,
              ((key === 'up' && first) || (key === 'down' && last)) && styles.off,
            ]}
          >
            <Glyph size={20} weight="bold" color={key === 'warmups' ? c.alert : c.ink2} />
          </PressableScale>
        ))}
      </View>
      <SetHeader timed={timed} />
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
        style={[styles.add, { backgroundColor: c.tileHi }]}
      >
        <Plus size={18} weight="bold" color={c.ink} />
        <Text variant="verb">{w.addSet}</Text>
      </PressableScale>
      <Field
        label={w.note}
        accessibilityLabel={`${w.note}, ${item.exercise.name}`}
        boxTone="bg"
        placeholder={w.notePlaceholder}
        value={note}
        maxLength={200}
        onChangeText={setNote}
        onEndEditing={() => note !== (item.note ?? '') && onNote(item.id, note)}
      />
    </View>
  );
}, sameCard);

const styles = StyleSheet.create({
  card: {
    borderRadius: bento.radius,
    borderCurve: 'continuous',
    padding: bento.pad,
    gap: space.xs,
  },
  // the actions wrap under the name: six 44 dp targets beside it left a long name a few letters
  head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' },
  name: { width: '100%', gap: 2 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
  add: {
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
