import { View } from 'react-native';

import { MEAL_SLOTS, type MealSlot } from '@/domain/fuel';
import { strings } from '@/strings';
import { Chip, ChipRow } from '@/ui/Choice';

/** One of the five meal slots, as wrapping chips. */
export function SlotPicker({
  value,
  onChange,
}: {
  value: MealSlot;
  onChange: (s: MealSlot) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={strings.fuel.slot}>
      <ChipRow>
        {MEAL_SLOTS.map((s) => (
          <Chip
            key={s}
            role="radio"
            label={strings.fuel.slots[s]}
            selected={s === value}
            onPress={() => onChange(s)}
          />
        ))}
      </ChipRow>
    </View>
  );
}
