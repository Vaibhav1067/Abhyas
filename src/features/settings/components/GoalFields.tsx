import { Controller, type FieldPath, type UseFormReturn, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import {
  DSA_LANGUAGES,
  goalDefaults,
  type GoalsForm,
  type GoalsFormInput,
  LIMITS,
  PROTEIN_FACTOR,
  suggestProteinGoal,
} from '@/domain/goals';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { Chip, ChipRow } from '@/ui/Choice';
import { Field } from '@/ui/Field';
import { PressableScale } from '@/ui/PressableScale';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';

import { Section } from './Section';

export type GoalsFormApi = UseFormReturn<GoalsFormInput, unknown, GoalsForm>;
type StringField = Exclude<FieldPath<GoalsFormInput>, 'proteinFactor'>;

const errorFor: Partial<Record<StringField, string>> = {
  bodyWeightKg: strings.form.between(...LIMITS.bodyWeightKg, strings.units.kg),
  proteinGoalG: strings.form.between(...LIMITS.proteinGoalG, strings.units.g),
  waterGoalMl: strings.form.between(...LIMITS.waterGoalMl, strings.units.ml),
  dsaTarget: strings.form.between(...LIMITS.dsaTarget),
  dsaSolvedBefore: strings.form.between(...LIMITS.dsaSolvedBefore),
  dsaTargetDate: strings.form.date,
  dsaLanguage: strings.form.required,
};

function TextField({
  form,
  name,
  label,
  suffix,
  numeric,
  placeholder,
  hint,
}: {
  form: GoalsFormApi;
  name: StringField;
  label: string;
  suffix?: string;
  numeric?: 'int' | 'decimal';
  placeholder?: string;
  hint?: string;
}) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Field
          label={label}
          suffix={suffix}
          value={field.value}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          placeholder={placeholder}
          hint={hint}
          keyboardType={numeric === 'decimal' ? 'decimal-pad' : numeric ? 'number-pad' : 'default'}
          error={fieldState.error ? errorFor[name] : undefined}
        />
      )}
    />
  );
}

export function NameField({ form }: { form: GoalsFormApi }) {
  return (
    <TextField
      form={form}
      name="name"
      label={strings.goals.name}
      placeholder={strings.goals.namePlaceholder}
    />
  );
}

/** Body weight, the "weight × factor" helper, the protein goal and the water goal. */
export function BodyProteinFields({ form }: { form: GoalsFormApi }) {
  const [weight, factor] = useWatch({
    control: form.control,
    name: ['bodyWeightKg', 'proteinFactor'],
  });
  const suggested = suggestProteinGoal(Number(weight), factor);
  return (
    <>
      <TextField
        form={form}
        name="bodyWeightKg"
        label={strings.goals.bodyWeight}
        suffix={strings.units.kg}
        numeric="decimal"
      />
      <Section label={strings.goals.factor} note={strings.goals.factorSource}>
        <Controller
          control={form.control}
          name="proteinFactor"
          render={({ field }) => (
            <Stepper
              value={field.value}
              onChange={(v) => field.onChange(Math.round(v * 10) / 10)}
              step={PROTEIN_FACTOR.step}
              min={PROTEIN_FACTOR.min}
              max={PROTEIN_FACTOR.max}
              unit={strings.units.gPerKg}
              format={(n) => n.toFixed(1)}
              accessibilityLabel={strings.goals.factor}
            />
          )}
        />
        {suggested ? (
          <BentoTile tone="proteinTile" style={styles.suggest}>
            <View style={styles.suggestRow}>
              <Text variant="body" color="onTile" style={styles.flex}>
                {strings.goals.suggested(Number(weight), factor.toFixed(1), suggested)}
              </Text>
              <PressableScale
                haptic
                hitSlop={4}
                accessibilityLabel={strings.goals.useSuggested(suggested)}
                onPress={() =>
                  form.setValue('proteinGoalG', String(suggested), {
                    shouldValidate: true,
                    shouldDirty: true,
                  })
                }
                style={styles.use}
              >
                <Text variant="verb" color="onTile">
                  {strings.goals.useSuggested(suggested)}
                </Text>
              </PressableScale>
            </View>
          </BentoTile>
        ) : (
          <Text variant="caption" color="ink2">
            {strings.goals.noWeight}
          </Text>
        )}
      </Section>
      <TextField
        form={form}
        name="proteinGoalG"
        label={strings.goals.proteinGoal}
        suffix={strings.units.g}
        numeric="int"
      />
      <TextField
        form={form}
        name="waterGoalMl"
        label={strings.goals.water}
        suffix={strings.units.ml}
        numeric="int"
      />
    </>
  );
}

/** DSA target, date, language and the count solved before the app. */
export function DsaFields({ form }: { form: GoalsFormApi }) {
  return (
    <>
      <TextField form={form} name="dsaTarget" label={strings.goals.dsaTarget} numeric="int" />
      <TextField
        form={form}
        name="dsaTargetDate"
        label={strings.goals.dsaDate}
        placeholder={goalDefaults.dsaTargetDate}
      />
      <Section label={strings.goals.dsaLanguage}>
        <Controller
          control={form.control}
          name="dsaLanguage"
          render={({ field }) => (
            <ChipRow>
              {DSA_LANGUAGES.map((l) => (
                <Chip
                  key={l}
                  role="radio"
                  label={l}
                  selected={field.value === l}
                  onPress={() => field.onChange(l)}
                />
              ))}
            </ChipRow>
          )}
        />
      </Section>
      <TextField
        form={form}
        name="dsaSolvedBefore"
        label={strings.goals.dsaSolved}
        numeric="int"
        hint={strings.goals.dsaSolvedNote}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  suggest: { marginTop: space.xxs },
  suggestRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  use: { paddingVertical: space.xs },
});
