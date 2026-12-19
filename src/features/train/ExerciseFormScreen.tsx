import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import {
  EQUIPMENT,
  type Equipment,
  type ExerciseInput,
  exerciseProblem,
  EXERCISE_TYPES,
  type ExerciseType,
  isEquipment,
  isExerciseType,
  isMuscle,
  MAX_EXERCISE_NAME,
  type Muscle,
  MUSCLES,
  WEIGHT_STEPS,
  weightStep,
} from '@/domain/exercises';
import { attempt, done } from '@/features/fuel/attempt';
import { BackHeader, Section } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Choice';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { type ExerciseRow, removeExercise, saveExercise, useExercise, useExercises } from './repo';

const f = strings.exerciseForm;

function toInput(e: ExerciseRow | undefined, name = ''): ExerciseInput {
  return {
    name: e?.name ?? name,
    primaryMuscle: e && isMuscle(e.primaryMuscle) ? e.primaryMuscle : 'chest',
    secondaryMuscles: (e?.secondaryMuscles ?? []).filter(isMuscle),
    equipment: e?.equipment && isEquipment(e.equipment) ? e.equipment : 'barbell',
    type: e && isExerciseType(e.type) ? e.type : 'weight_reps',
    weightStep: e?.weightStep ?? null,
    notes: e?.notes ?? null,
  };
}

function Form({ initial, existing }: { initial: ExerciseInput; existing?: ExerciseRow }) {
  const [v, setV] = useState(initial);
  const { list } = useExercises();
  const seeded = !!existing && !existing.isCustom;
  const others = list.filter((e) => e.id !== existing?.id).map((e) => e.name);
  const problem = seeded ? null : exerciseProblem(v, others);
  const set = (p: Partial<ExerciseInput>) => setV((x) => ({ ...x, ...p }));

  function save() {
    if (attempt(() => saveExercise(v, existing?.id))) router.back();
  }
  function remove() {
    if (!existing) return;
    Alert.alert(f.removeTitle, f.removeBody, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: f.remove,
        style: 'destructive',
        onPress: () => done(() => void removeExercise(existing.id)) && router.back(),
      },
    ]);
  }

  return (
    <View style={styles.wrap}>
      {seeded ? (
        <Text variant="caption" color="ink2">
          {f.seededNote}
        </Text>
      ) : (
        <>
          <Field
            label={f.name}
            value={v.name}
            maxLength={MAX_EXERCISE_NAME}
            onChangeText={(name) => set({ name })}
            error={v.name.trim() && problem ? f.problems[problem] : undefined}
          />
          <Section label={f.primary}>
            <ChipRow>
              {MUSCLES.map((m: Muscle) => (
                <Chip
                  key={m}
                  role="radio"
                  label={strings.muscles[m] ?? m}
                  selected={v.primaryMuscle === m}
                  onPress={() => set({ primaryMuscle: m })}
                />
              ))}
            </ChipRow>
          </Section>
          <Section label={f.secondary}>
            <ChipRow>
              {MUSCLES.filter((m) => m !== v.primaryMuscle).map((m) => (
                <Chip
                  key={m}
                  label={strings.muscles[m] ?? m}
                  selected={v.secondaryMuscles.includes(m)}
                  onPress={() =>
                    set({
                      secondaryMuscles: v.secondaryMuscles.includes(m)
                        ? v.secondaryMuscles.filter((x) => x !== m)
                        : [...v.secondaryMuscles, m],
                    })
                  }
                />
              ))}
            </ChipRow>
          </Section>
          <Section label={f.equipment}>
            <ChipRow>
              {EQUIPMENT.map((q: Equipment) => (
                <Chip
                  key={q}
                  role="radio"
                  label={strings.equipment[q] ?? q}
                  selected={v.equipment === q}
                  onPress={() => set({ equipment: q })}
                />
              ))}
            </ChipRow>
          </Section>
          <Section label={f.type}>
            <ChipRow>
              {EXERCISE_TYPES.map((t: ExerciseType) => (
                <Chip
                  key={t}
                  role="radio"
                  label={strings.exerciseTypes[t] ?? t}
                  selected={v.type === t}
                  onPress={() => set({ type: t })}
                />
              ))}
            </ChipRow>
          </Section>
        </>
      )}
      <Section label={f.step}>
        <ChipRow>
          <Chip
            role="radio"
            label={f.stepDefault(weightStep({ equipment: v.equipment }))}
            selected={v.weightStep === null}
            onPress={() => set({ weightStep: null })}
          />
          {WEIGHT_STEPS.map((s) => (
            <Chip
              key={s}
              role="radio"
              label={`${s} ${strings.units.kg}`}
              selected={v.weightStep === s}
              onPress={() => set({ weightStep: s })}
            />
          ))}
        </ChipRow>
      </Section>
      <Field
        label={f.notes}
        value={v.notes ?? ''}
        multiline
        maxLength={200}
        onChangeText={(notes) => set({ notes })}
      />
      <Button label={strings.common.save} disabled={!!problem} onPress={save} />
      {existing ? (
        <Button label={f.remove} tone="tile" onTone="alertText" onPress={remove} />
      ) : null}
    </View>
  );
}

/** New custom exercise, or edit one (seeded ones: weight step and notes only). */
export function ExerciseFormScreen() {
  const { id, name } = useLocalSearchParams<{ id?: string; name?: string }>();
  const existing = useExercise(id);
  const waiting = !!id && !existing;
  return (
    <Screen>
      <BackHeader title={existing ? existing.name : f.newTitle} />
      {waiting ? null : (
        <Form
          key={existing?.id ?? 'new'}
          initial={toInput(existing, name ?? '')}
          existing={existing}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ wrap: { gap: space.md } });
