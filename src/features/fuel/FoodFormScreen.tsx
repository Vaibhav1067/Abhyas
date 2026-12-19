import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { Alert } from 'react-native';

import {
  FOOD_LIMITS,
  type FoodForm,
  type FoodFormInput,
  foodFormSchema,
  foodFromForm,
  GRAM_SERVING_LABEL,
} from '@/domain/fuel';
import { BackHeader, Section } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';

import { attempt } from './attempt';
import { type FoodRow, removeCustomFood, saveCustomFood, useFoods } from './repo';

type Name = keyof FoodFormInput;

const errorFor: Record<Name, string> = {
  name: strings.form.required,
  protein: strings.form.between(...FOOD_LIMITS.protein, strings.units.g),
  kcal: strings.form.between(...FOOD_LIMITS.kcal),
  carbs: strings.form.between(...FOOD_LIMITS.macro, strings.units.g),
  fat: strings.form.between(...FOOD_LIMITS.macro, strings.units.g),
  servingLabel: strings.fuel.servingBadName,
  servingGrams: strings.fuel.servingBoth,
};

const str = (n: number | null | undefined) => (n == null ? '' : String(n));

function initialValues(food: FoodRow | undefined, name: string): FoodFormInput {
  const own = food?.servings.find((s) => s.label !== GRAM_SERVING_LABEL);
  return {
    name: food?.name ?? name,
    protein: str(food?.proteinPer100g),
    kcal: str(food?.kcalPer100g),
    carbs: str(food?.carbsPer100g),
    fat: str(food?.fatPer100g),
    servingLabel: own?.label ?? '',
    servingGrams: str(own?.grams),
  };
}

function FoodFormView({ food, name, macros }: { food?: FoodRow; name: string; macros: boolean }) {
  const form = useForm<FoodFormInput, unknown, FoodForm>({
    resolver: zodResolver(foodFormSchema),
    defaultValues: initialValues(food, name),
    mode: 'onTouched',
  });

  const field = (
    n: Name,
    label: string,
    opts: { suffix?: string; numeric?: boolean; placeholder?: string } = {},
  ) => (
    <Controller
      control={form.control}
      name={n}
      render={({ field: f, fieldState }) => (
        <Field
          label={label}
          suffix={opts.suffix}
          placeholder={opts.placeholder}
          value={f.value}
          onChangeText={f.onChange}
          onBlur={f.onBlur}
          keyboardType={opts.numeric ? 'decimal-pad' : 'default'}
          error={fieldState.error ? errorFor[n] : undefined}
        />
      )}
    />
  );

  const save = form.handleSubmit((v) => {
    if (attempt(() => saveCustomFood(foodFromForm(v), food?.id)) !== undefined) router.back();
  });

  function remove() {
    if (!food) return;
    Alert.alert(strings.fuel.deleteFoodTitle, strings.fuel.deleteFoodBody, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.fuel.deleteFood,
        style: 'destructive',
        onPress: () => {
          if (attempt(() => removeCustomFood(food.id)) !== undefined) router.back();
        },
      },
    ]);
  }

  return (
    <>
      {field('name', strings.fuel.foodName)}
      <Section label={strings.fuel.per100Note}>
        {field('protein', strings.fuel.protein100, { suffix: strings.units.g, numeric: true })}
        {macros ? (
          <>
            {field('kcal', strings.fuel.kcal100, {
              suffix: strings.fuel.macros.kcal,
              numeric: true,
            })}
            {field('carbs', strings.fuel.carbs100, { suffix: strings.units.g, numeric: true })}
            {field('fat', strings.fuel.fat100, { suffix: strings.units.g, numeric: true })}
          </>
        ) : null}
      </Section>
      <Section label={strings.fuel.ownServing} note={strings.fuel.ownServingNote}>
        {field('servingLabel', strings.fuel.servingName, {
          placeholder: strings.fuel.servingNamePlaceholder,
        })}
        {field('servingGrams', strings.fuel.servingGrams, {
          suffix: strings.units.g,
          numeric: true,
        })}
      </Section>
      <Button label={strings.common.save} onPress={save} />
      {food ? (
        <Button label={strings.fuel.deleteFood} tone="tile" onTone="alertText" onPress={remove} />
      ) : null}
    </>
  );
}

/** Create a custom food (`?name=` prefills) or edit one (`?id=`). */
export function FoodFormScreen() {
  const { id, name } = useLocalSearchParams<{ id?: string; name?: string }>();
  const { settings, loaded: settingsLoaded } = useSettings();
  const { foods, loaded } = useFoods();
  const food = id ? foods.find((f) => f.id === id && f.isCustom) : undefined;
  const ready = loaded && settingsLoaded && (!id || food);
  return (
    <Screen>
      <BackHeader title={food ? strings.fuel.editFoodTitle : strings.fuel.newFoodTitle} />
      {ready ? <FoodFormView food={food} name={name ?? ''} macros={settings.macros} /> : null}
    </Screen>
  );
}
