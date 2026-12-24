import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { weightStep } from '@/domain/exercises';
import { BAR_KG, type SetType } from '@/domain/lifting';
import { attempt, done } from '@/features/fuel/attempt';
import { setSetting, useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, ChipRow, Toggle } from '@/ui/Choice';
import { Field } from '@/ui/Field';
import { Ruler } from '@/ui/Ruler';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';

import { type ExerciseRow, type SetRow, updateSet } from '../repo';
import { elapsedSec, kg, useNow } from '../useNow';
import { BarLoad } from './BarLoad';

const SET_TYPES: SetType[] = ['warmup', 'normal', 'drop', 'failure'];
const RPES = [6, 7, 8, 9, 10] as const;

type Props = {
  set: SetRow;
  exercise: ExerciseRow;
  plates: { kg: number; count: number }[];
  onDuplicate: () => void;
  onRemove: () => void;
  onDone: () => void;
};

const fmt = (n: number) => kg(n);

/**
 * Seconds counted from a stored start instant (settings `setTimer`), so a killed app picks the
 * stopwatch up again; written to the set when stopped.
 */
function Stopwatch({ setId, onStop }: { setId: string; onStop: (sec: number) => void }) {
  const { settings } = useSettings();
  const timer = settings.setTimer;
  const start = timer?.setId === setId ? timer.startedAt : null;
  const now = useNow(250, start !== null);
  return (
    <Button
      label={
        start === null
          ? strings.workout.stopwatch
          : `${strings.workout.stop} · ${Math.floor((now - start) / 1000)} ${strings.workout.seconds}`
      }
      tone="tile"
      onTone="ink"
      onPress={() => {
        if (start === null)
          return attempt(() => setSetting('setTimer', { setId, startedAt: Date.now() }));
        onStop(elapsedSec(start));
        attempt(() => setSetting('setTimer', null));
      }}
    />
  );
}

/** Adjust one set: steppers and the number keyboard, set type, RPE, plates. Saved on every change. */
export function SetSheet({ set, exercise, plates, onDuplicate, onRemove, onDone }: Props) {
  const save = (patch: Parameters<typeof updateSet>[1]) => attempt(() => updateSet(set.id, patch));
  const step = weightStep(exercise);
  const timing = useSettings().settings.setTimer?.setId === set.id;
  const type = exercise.type;
  const [typed, setTyped] = useState(set.weightKg == null ? '' : String(set.weightKg));
  // a stepper or plate tap changes the weight: show it in the field too (state adjusted in render)
  const [shownWeight, setShownWeight] = useState(set.weightKg);
  if (shownWeight !== set.weightKg) {
    setShownWeight(set.weightKg);
    if (Number(typed.replace(',', '.')) !== set.weightKg) {
      setTyped(set.weightKg == null ? '' : String(set.weightKg));
    }
  }
  // while the ruler is dragged, its number shows everywhere; the saved one takes over when it moves
  const [drag, setDrag] = useState<{ was: number | null; now: number } | null>(null);
  if (drag && drag.was !== set.weightKg) setDrag(null);
  const weight = drag?.now ?? set.weightKg ?? 0;
  const w = strings.workout;

  return (
    <View style={styles.wrap}>
      <ChipRow>
        {SET_TYPES.map((t) => (
          <Chip
            key={t}
            role="radio"
            label={w.setTypeNames[t]}
            selected={set.setType === t}
            onPress={() => save({ setType: t })}
          />
        ))}
      </ChipRow>

      {type === 'weight_reps' ? (
        <>
          <Stepper
            value={weight}
            onChange={(v) => save({ weightKg: v })}
            step={step}
            min={0}
            max={1000}
            unit={strings.units.kg}
            format={fmt}
            accessibilityLabel={w.weight}
          />
          <Ruler
            value={set.weightKg ?? 0}
            step={step}
            min={0}
            max={1000}
            onPreview={(now) => setDrag({ was: set.weightKg, now })}
            onChange={(v) => {
              const saved = done(() => updateSet(set.id, { weightKg: v }));
              if (!saved) setDrag(null);
              return saved;
            }}
          />
          <Field
            label={w.weight}
            value={typed}
            keyboardType="decimal-pad"
            suffix={strings.units.kg}
            input={BottomSheetTextInput}
            onChangeText={(t) => {
              setTyped(t);
              const n = Number(t.replace(',', '.'));
              if (t.trim() && Number.isFinite(n) && n >= 0 && n <= 1000) save({ weightKg: n });
            }}
          />
          {exercise.equipment === 'barbell' && weight >= BAR_KG ? (
            <View style={styles.gap}>
              <Text variant="label" color="ink2">
                {w.plates}
              </Text>
              <BarLoad total={weight} plates={plates} onUse={(v) => save({ weightKg: v })} />
            </View>
          ) : null}
          <View style={styles.toggle}>
            <View style={styles.flex}>
              <Text variant="body">{w.perSide}</Text>
              <Text variant="caption" color="ink2">
                {w.perSideNote}
              </Text>
            </View>
            <Toggle
              value={set.perSide}
              onChange={(v) => save({ perSide: v })}
              accessibilityLabel={w.perSide}
            />
          </View>
        </>
      ) : null}

      {type === 'bodyweight_reps' ? (
        <View style={styles.gap}>
          <Text variant="label" color="ink2">
            {w.added}
          </Text>
          <Stepper
            value={set.addedOrAssistKg ?? 0}
            onChange={(v) => save({ addedOrAssistKg: v === 0 ? null : v })}
            step={step}
            min={-200}
            max={200}
            unit={strings.units.kg}
            format={(n) => (n > 0 ? `+${fmt(n)}` : fmt(n))}
            accessibilityLabel={w.added}
          />
        </View>
      ) : null}

      {type === 'duration' || type === 'distance_duration' ? (
        <>
          <Stepper
            value={set.durationSec ?? 0}
            onChange={(v) => {
              save({ durationSec: v });
              // a time set by hand wins: a watch left running would overwrite it on the tick
              if (timing) attempt(() => setSetting('setTimer', null));
            }}
            step={5}
            min={0}
            max={86400}
            unit={w.seconds}
            accessibilityLabel={w.time}
          />
          <Stopwatch setId={set.id} onStop={(sec) => save({ durationSec: sec })} />
        </>
      ) : (
        <Stepper
          value={set.reps ?? 0}
          onChange={(v) => save({ reps: v })}
          min={0}
          max={1000}
          accessibilityLabel={w.reps}
        />
      )}

      <View style={styles.gap}>
        <Text variant="label" color="ink2">
          {w.rpe}
        </Text>
        <ChipRow>
          <Chip
            role="radio"
            label={w.rpeOff}
            selected={set.rpe === null}
            onPress={() => save({ rpe: null })}
          />
          {RPES.map((r) => (
            <Chip
              key={r}
              role="radio"
              label={String(r)}
              accessibilityLabel={`${w.rpe} ${r}`}
              selected={set.rpe === r}
              onPress={() => save({ rpe: r })}
            />
          ))}
        </ChipRow>
      </View>

      <ChipRow>
        <Chip role="button" label={w.duplicateSet} selected={false} onPress={onDuplicate} />
        <Chip role="button" label={w.removeSet} selected={false} onPress={onRemove} />
      </ChipRow>
      <Button label={w.done} onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  gap: { gap: space.xs },
  flex: { flex: 1 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
