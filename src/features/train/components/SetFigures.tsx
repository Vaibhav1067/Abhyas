import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { weightStep } from '@/domain/exercises';
import { BAR_KG } from '@/domain/lifting';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { DotNumber, dotWidth } from '@/ui/DotNumber';
import { PressableScale } from '@/ui/PressableScale';
import { Ruler } from '@/ui/Ruler';
import { Text } from '@/ui/Text';
import { useFocused } from '@/ui/useFocused';

import type { ExerciseRow, SetRow } from '../repo';
import { clock, kg, useNow } from '../useNow';
import { BarLoad } from './BarLoad';

const w = strings.workout;
/** The digits: as big as leaves the ruler beside them room to be dragged. */
const SIZE = { phone: 76, narrow: 60 };
const NARROW = 400;
/** from here on a weight has three digits, or soon will */
const HEAVY = 95;

export type SetNumbers = Partial<
  Pick<SetRow, 'weightKg' | 'addedOrAssistKg' | 'reps' | 'durationSec'>
>;

type Figure = {
  field: keyof SetNumbers;
  name: string;
  unit: string;
  step: number;
  min: number;
  max: number;
  /** the widest it usually gets: its room, so the ruler beside it stays put */
  widest: string;
  show: (n: number) => string;
  speak: (n: number) => string;
};

const same = (n: number) => kg(n);
const inKg = (n: string) => `${n} ${strings.units.kg}`;
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${kg(Math.abs(n))}`;

/** The numbers a set is made of, each with the ruler that fits it. */
function figuresOf(set: SetRow, exercise: ExerciseRow): Figure[] {
  const { type } = exercise;
  if (type === 'duration' || type === 'distance_duration') {
    return [
      {
        field: 'durationSec',
        name: w.time,
        unit: w.seconds,
        step: 5,
        min: 0,
        max: 86400,
        widest: '120',
        show: same,
        speak: w.spokenSeconds,
      },
    ];
  }
  const reps: Figure = {
    field: 'reps',
    name: w.reps,
    unit: w.reps,
    step: 1,
    min: 0,
    max: 1000,
    widest: '12',
    show: same,
    speak: w.spokenReps,
  };
  const step = weightStep(exercise);
  if (type === 'bodyweight_reps') {
    if (!set.addedOrAssistKg) return [reps];
    const added: Figure = {
      field: 'addedOrAssistKg',
      name: w.added,
      unit: strings.units.kg,
      step,
      min: -200,
      max: 200,
      widest: '+12.5',
      show: signed,
      speak: (n) => inKg(signed(n)),
    };
    return [added, reps];
  }
  const weight: Figure = {
    field: 'weightKg',
    name: w.weight,
    unit: strings.units.kg,
    step,
    min: 0,
    max: 1000,
    widest: (set.weightKg ?? 0) >= HEAVY ? '102.5' : '62.5',
    show: same,
    speak: (n) => inKg(kg(n)),
  };
  return [weight, reps];
}

/** A set as TalkBack says it: "60 kg, 8 reps". Numbers not set yet are left out. */
export const spokenNumbers = (set: SetRow, exercise: ExerciseRow) =>
  figuresOf(set, exercise)
    .flatMap((f) => {
      const n = set[f.field];
      return n == null ? [] : [f.speak(n)];
    })
    .join(', ');

function Stopwatch({ since, size }: { since: number; size: number }) {
  const now = useNow(1000, useFocused());
  return <DotNumber value={clock(now - since)} size={size} color="onSession" />;
}

type Props = {
  set: SetRow;
  exercise: ExerciseRow;
  plates: { kg: number; count: number }[];
  /** when the set's stopwatch started, if it runs */
  since: number | null;
  /** spoken for the numbers, which open the full editor */
  editLabel: string;
  onEdit: () => void;
  /** false when it could not be saved */
  onChange: (numbers: SetNumbers) => boolean;
};

/**
 * The set to do now: big numbers that open the editor, each with a ruler to drag beside it, and the
 * bar loading itself underneath.
 */
export function SetFigures({ set, exercise, plates, since, editLabel, onEdit, onChange }: Props) {
  const size = useWindowDimensions().width < NARROW ? SIZE.narrow : SIZE.phone;
  // what the finger is on, shown until the saved number moves (state adjusted in render)
  const [draft, setDraft] = useState<{
    id: string;
    field: keyof SetNumbers;
    was: number | null;
    now: number;
  } | null>(null);
  if (draft && (draft.id !== set.id || set[draft.field] !== draft.was)) setDraft(null);
  const shown = draft ? { ...set, [draft.field]: draft.now } : set;

  const figures = figuresOf(set, exercise);
  // a weight that was never set starts at the empty bar, not at zero
  const barbell = exercise.equipment === 'barbell' && exercise.type === 'weight_reps';
  const start = (f: Figure) => (f.field === 'weightKg' && barbell ? BAR_KG : 0);
  const load = shown.weightKg ?? BAR_KG;

  function save(f: Figure, n: number) {
    if (n === set[f.field]) return true;
    // no added weight is stored as none, like in the editor
    const value = f.field === 'addedOrAssistKg' && n === 0 ? null : n;
    const saved = onChange({ [f.field]: value });
    if (!saved) setDraft(null);
    return saved;
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <PressableScale
          onPress={onEdit}
          accessibilityLabel={editLabel}
          style={[
            styles.numbers,
            { minWidth: Math.max(...figures.map((f) => dotWidth(f.widest, size))) },
          ]}
        >
          {since !== null ? (
            <Stopwatch since={since} size={size} />
          ) : (
            figures.map((f) => {
              const n = shown[f.field];
              return (
                <View key={f.field}>
                  <DotNumber value={n == null ? '–' : f.show(n)} size={size} color="onSession" />
                  <Text variant="label" color="onSession2">
                    {f.unit}
                  </Text>
                </View>
              );
            })
          )}
        </PressableScale>
        {since === null ? (
          <View style={styles.rulers}>
            {figures.map((f) => (
              <View key={f.field} style={styles.ruler}>
                <Ruler
                  // the next set starts at its own number
                  key={set.id}
                  value={set[f.field] ?? start(f)}
                  step={f.step}
                  min={f.min}
                  max={f.max}
                  color="onSession"
                  markColor="onSession2"
                  accessibilityLabel={f.name}
                  spoken={set[f.field] == null ? w.notSet : f.speak(set[f.field] ?? 0)}
                  onPreview={(now) =>
                    setDraft({ id: set.id, field: f.field, was: set[f.field], now })
                  }
                  onChange={(n) => save(f, n)}
                />
              </View>
            ))}
          </View>
        ) : null}
      </View>
      {barbell ? (
        // its room is kept below the bar's own weight: a ruler that moves slips from the finger
        <View style={styles.load}>
          {load >= BAR_KG ? (
            <BarLoad total={load} plates={plates} color="onSession" color2="onSession2" />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.md },
  numbers: { gap: space.xs },
  load: { minHeight: 48, justifyContent: 'center' },
  rulers: { flex: 1, gap: space.xs },
  // level with the digits of its own number, above the unit
  ruler: { flex: 1, justifyContent: 'center', paddingBottom: 14 },
});
