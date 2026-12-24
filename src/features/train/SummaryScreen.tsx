import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { workoutSummary } from '@/domain/lifting';
import { receiptLines } from '@/domain/receipt';
import { attempt } from '@/features/fuel/attempt';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Choice';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { Headline, Text } from '@/ui/Text';

import { Receipt } from './components/Receipt';
import { setWorkoutMeta, useDayTemplate, useWorkout, type WorkoutExerciseView } from './repo';

const ENERGY = [1, 2, 3, 4, 5] as const;

/** Finished this recently = just now: only then does the receipt print. Reopened later, it is there. */
const JUST_NOW_MS = 60_000;

/** After the workout: its printed receipt, then energy and notes. */
export function SummaryScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { workout, exercises, loaded } = useWorkout(id);
  if (!workout || !loaded) return <Screen>{null}</Screen>;
  return <Summary workout={workout} exercises={exercises} />;
}

type Loaded = {
  workout: NonNullable<ReturnType<typeof useWorkout>['workout']>;
  exercises: WorkoutExerciseView[];
};

function Summary({ workout, exercises }: Loaded) {
  const [notes, setNotes] = useState<string | null>(null);
  const day = useDayTemplate(workout.programDayId ?? undefined);
  const endedAt = workout.endedAt ?? workout.startedAt;
  // decided once: saving energy or notes renders this again and must not print it again
  const [justNow] = useState(() => Date.now() - endedAt < JUST_NOW_MS);
  const items = exercises.map((e) => ({
    id: e.id,
    name: e.exercise.name,
    type: e.exercise.type,
    primaryMuscle: e.exercise.primaryMuscle,
    sets: e.sets,
  }));
  const s = workoutSummary(items, workout.startedAt, endedAt);
  // energy and notes wait too, or they would jump down when the paper arrives
  if (!day.loaded) return <Screen>{null}</Screen>;
  return (
    <Screen>
      <View style={styles.header}>
        <Headline>{strings.summary.title}</Headline>
      </View>
      <Receipt
        dayName={day.day?.name ?? null}
        startedAt={workout.startedAt}
        endedAt={endedAt}
        minutes={s.minutes}
        volumeKg={s.volumeKg}
        lines={receiptLines(items)}
        print={justNow}
      />
      <Text variant="label" color="ink2" style={styles.section}>
        {strings.summary.energy}
      </Text>
      <ChipRow>
        {ENERGY.map((n) => (
          <Chip
            key={n}
            role="radio"
            label={String(n)}
            accessibilityLabel={strings.summary.energyLevel(n)}
            selected={workout.energy === n}
            onPress={() =>
              attempt(() => setWorkoutMeta(workout.id, { energy: workout.energy === n ? null : n }))
            }
          />
        ))}
      </ChipRow>
      <View style={styles.section}>
        <Field
          label={strings.summary.notes}
          placeholder={strings.summary.notesPlaceholder}
          value={notes ?? workout.notes ?? ''}
          multiline
          maxLength={500}
          onChangeText={setNotes}
          onEndEditing={() =>
            notes !== null && attempt(() => setWorkoutMeta(workout.id, { notes }))
          }
        />
      </View>
      <Button
        label={strings.summary.back}
        style={styles.section}
        onPress={() => {
          if (notes !== null) attempt(() => setWorkoutMeta(workout.id, { notes }));
          router.back();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { marginTop: space.xs, marginBottom: space.xs },
  section: { marginTop: space.md },
});
