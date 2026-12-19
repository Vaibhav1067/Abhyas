import { type ComponentType, useState } from 'react';
import { StyleSheet, type TextInputProps, View } from 'react-native';

import { FOOD_LIMITS, type MealSlot } from '@/domain/fuel';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';

import { SlotPicker } from './SlotPicker';

export type QuickProtein = { proteinG: number; label: string | null; mealSlot: MealSlot };

/** Grams of protein with no food, for eating out. Shown in a sheet on Fuel. */
export function QuickProteinForm({
  initialSlot,
  onSubmit,
  textInput,
}: {
  initialSlot: MealSlot;
  onSubmit: (q: QuickProtein) => void;
  textInput?: ComponentType<TextInputProps>;
}) {
  const [grams, setGrams] = useState(20);
  const [label, setLabel] = useState('');
  const [slot, setSlot] = useState(initialSlot);
  const [min, max] = FOOD_LIMITS.quickProtein;
  return (
    <View style={styles.form}>
      <Text variant="label" color="ink2">
        {strings.fuel.quickGrams}
      </Text>
      <Stepper
        value={grams}
        onChange={setGrams}
        min={min}
        max={max}
        unit={strings.units.g}
        accessibilityLabel={strings.fuel.quickGrams}
      />
      <Field
        label={strings.fuel.quickLabel}
        placeholder={strings.fuel.quickLabelPlaceholder}
        value={label}
        onChangeText={setLabel}
        maxLength={40}
        input={textInput}
      />
      <SlotPicker value={slot} onChange={setSlot} />
      <Button
        label={strings.fuel.add}
        tone="proteinTile"
        onTone="onTile"
        onPress={() => onSubmit({ proteinG: grams, label: label.trim() || null, mealSlot: slot })}
      />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: space.md } });
