import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { workoutSummary } from '@/domain/lifting';
import { attempt } from '@/features/fuel/attempt';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Choice';
import { DotNumber } from '@/ui/DotNumber';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { Sticker } from '@/ui/Sticker';
import { Headline, Text } from '@/ui/Text';

import { setWorkoutMeta, useWorkout } from './repo';

const ENERGY = [1, 2, 3, 4, 5] as const;

/** After the workout: duration, volume, sets, new bests, muscles hit; energy and notes. */
export function SummaryScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { workout, exercises } = useWorkout(id);
  const [notes, setNotes] = useState<string | null>(null);
  if (!workout) return <Screen>{null}</Screen>;
  const s = workoutSummary(
    exercises.map((e) => ({
      type: e.exercise.type,
      primaryMuscle: e.exercise.primaryMuscle,
      sets: e.sets,
    })),
    workout.startedAt,
    workout.endedAt ?? workout.startedAt,
  );
  const stat = (label: string, value: number) => (
    <BentoTile tone="sessionTile" accessibilityLabel={`${label} ${value}`}>
      <Text variant="label" color="onSession2">
        {label}
      </Text>
      <View style={styles.bottom}>
        <DotNumber value={value} size={34} color="onSession" />
      </View>
    </BentoTile>
  );
  return (
    <Screen>
      <View style={styles.header}>
        <Headline>{strings.summary.title}</Headline>
      </View>
      <BentoRow>
        {stat(strings.summary.duration, s.minutes)}
        {stat(strings.summary.volume, Math.round(s.volumeKg))}
      </BentoRow>
      <BentoRow>
        {stat(strings.summary.sets, s.sets)}
        <BentoTile accessibilityLabel={`${strings.summary.prs} ${s.prs}`}>
          <Text variant="label" color="ink2">
            {strings.summary.prs}
          </Text>
          {s.prs > 0 ? <Sticker label={strings.stickers.newBest} style={styles.sticker} /> : null}
          <View style={styles.bottom}>
            <DotNumber value={s.prs} size={34} />
          </View>
        </BentoTile>
      </BentoRow>
      <Text variant="label" color="ink2" style={styles.section}>
        {strings.summary.muscles}
      </Text>
      <Text variant="body">
        {s.muscles.length
          ? s.muscles.map((m) => strings.muscles[m] ?? m).join(' · ')
          : strings.summary.none}
      </Text>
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
  bottom: { marginTop: 'auto' },
  section: { marginTop: space.md },
  // beside the number: at the top it covered the tile's label
  sticker: { position: 'absolute', bottom: 12, right: 8 },
});
