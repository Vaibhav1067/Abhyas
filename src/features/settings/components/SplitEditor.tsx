import { Plus, X } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import {
  addRotationDay,
  applyPreset,
  DEFAULT_PLATE_COUNT,
  MAX_DAY_NAME,
  MAX_ROTATION_DAYS,
  PRESETS,
  type Split,
  type SplitDay,
  type SplitMode,
  splitProblem,
  STANDARD_PLATES,
  trainingDaysPerWeek,
  withMode,
} from '@/domain/split';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Chip, ChipRow, Segmented, Toggle } from '@/ui/Choice';
import { Field } from '@/ui/Field';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { Section } from './Section';

const MODES: readonly SplitMode[] = ['fixed_weekdays', 'rotation'];

function DayRow({
  label,
  day,
  onChange,
  onRemove,
}: {
  label: string;
  day: SplitDay;
  onChange: (d: SplitDay) => void;
  onRemove?: () => void;
}) {
  const { c } = useTheme();
  const rest = day.kind === 'rest';
  return (
    <View style={styles.dayRow}>
      <View style={styles.flex}>
        <Field
          label={label}
          value={day.name}
          editable={!rest}
          maxLength={MAX_DAY_NAME}
          placeholder={strings.split.days.push}
          onChangeText={(name) => onChange({ ...day, name })}
        />
      </View>
      <View style={styles.restCol}>
        <Text variant="label" color="ink2">
          {strings.split.rest}
        </Text>
        <Toggle
          value={rest}
          accessibilityLabel={strings.split.restToggle(label)}
          onChange={(on) =>
            onChange({
              ...day,
              kind: on ? 'rest' : 'workout',
              name: on ? strings.split.days.rest : '',
            })
          }
        />
      </View>
      {onRemove ? (
        <PressableScale
          hitSlop={8}
          accessibilityLabel={strings.split.removeDay(label)}
          onPress={onRemove}
          style={styles.remove}
        >
          <X size={20} weight="bold" color={c.ink} />
        </PressableScale>
      ) : null}
    </View>
  );
}

/** Preset or custom split: schedule mode, day names, rest days. Exercises come in Train (M4). */
export function SplitEditor({ value, onChange }: { value: Split; onChange: (s: Split) => void }) {
  const { c } = useTheme();
  const fixed = value.mode === 'fixed_weekdays';
  // edit by index into value.days; a week is shown Mon…Sun whatever order it is stored in
  const order = value.days
    .map((_, i) => i)
    .sort((a, b) => (fixed ? (value.days[a].weekday ?? 0) - (value.days[b].weekday ?? 0) : a - b));
  const setDay = (i: number, d: SplitDay) =>
    onChange({ ...value, days: value.days.map((x, j) => (j === i ? d : x)) });
  const problem = splitProblem(value);

  return (
    <View style={styles.wrap}>
      <Section label={strings.split.presetsLabel}>
        <ChipRow>
          {PRESETS.map((p) => (
            <Chip
              key={p.key}
              role="radio"
              label={strings.split.presets[p.key]}
              selected={value.name === strings.split.presets[p.key]}
              onPress={() => onChange(applyPreset(value, p.key))}
            />
          ))}
        </ChipRow>
      </Section>

      <View style={styles.name}>
        <Field
          label={strings.split.splitName}
          value={value.name}
          maxLength={MAX_DAY_NAME}
          onChangeText={(name) => onChange({ ...value, name })}
        />
      </View>

      <Section label={strings.split.schedule} note={strings.split.modeNote[value.mode]}>
        <Segmented
          options={MODES}
          value={value.mode}
          labels={strings.split.modes}
          onChange={(m) => onChange(withMode(value, m))}
          accessibilityLabel={strings.split.schedule}
        />
      </Section>

      <Section
        label={strings.split.perWeek(trainingDaysPerWeek(value))}
        note={strings.split.exercisesLater}
      >
        {order.map((i, pos) => {
          const d = value.days[i];
          const label = fixed
            ? strings.split.weekdays[(d.weekday ?? 1) - 1]
            : strings.split.dayN(pos + 1);
          return (
            <DayRow
              key={d.id ?? `${value.mode}-${i}`}
              label={label}
              day={d}
              onChange={(next) => setDay(i, next)}
              onRemove={
                !fixed && value.days.length > 1
                  ? () => onChange({ ...value, days: value.days.filter((_, j) => j !== i) })
                  : undefined
              }
            />
          );
        })}
        {!fixed && value.days.length < MAX_ROTATION_DAYS ? (
          <PressableScale
            haptic
            accessibilityLabel={strings.split.addDay}
            onPress={() => onChange(addRotationDay(value))}
            style={[styles.add, { backgroundColor: c.tile }]}
          >
            <Plus size={20} weight="bold" color={c.ink} />
            <Text variant="verb">{strings.split.addDay}</Text>
          </PressableScale>
        ) : null}
        {problem ? (
          <Text variant="caption" color="alertText" accessibilityLiveRegion="polite">
            {strings.split.problems[problem]}
          </Text>
        ) : null}
      </Section>
    </View>
  );
}

/** The plates at the user's gym: tap a plate to include or drop it. */
export function PlatesPicker({
  value,
  onChange,
}: {
  value: { kg: number; count: number }[];
  onChange: (v: { kg: number; count: number }[]) => void;
}) {
  const has = (kg: number) => value.some((p) => p.kg === kg && p.count > 0);
  return (
    <Section label={strings.split.plates} note={strings.split.platesNote}>
      <ChipRow>
        {STANDARD_PLATES.map((kg) => (
          <Chip
            key={kg}
            label={strings.split.plateKg(kg)}
            selected={has(kg)}
            onPress={() =>
              onChange(
                has(kg)
                  ? value.filter((p) => p.kg !== kg)
                  : // shortcut: one default count per plate; per-plate counts can come with the plate calculator (M4)
                    [...value, { kg, count: DEFAULT_PLATE_COUNT }].sort((a, b) => b.kg - a.kg),
              )
            }
          />
        ))}
      </ChipRow>
    </Section>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xxs },
  name: { marginTop: space.md },
  flex: { flex: 1 },
  dayRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  restCol: { alignItems: 'center', gap: 4, paddingBottom: 10 },
  remove: { width: 40, height: 54, alignItems: 'center', justifyContent: 'center' },
  add: {
    minHeight: 54,
    borderRadius: 16,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
