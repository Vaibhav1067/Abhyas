import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatQty, nutrientsFor } from '@/domain/fuel';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Choice';
import { DotNumber } from '@/ui/DotNumber';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';

import type { FoodRow } from '../repo';

/** Pick a serving and how many; the protein updates as you go. */
export function ServingPicker({
  food,
  macros,
  onAdd,
}: {
  food: FoodRow;
  macros: boolean;
  onAdd: (servingId: string, quantity: number) => void;
}) {
  const [servingId, setServingId] = useState(food.defaultServingId ?? food.servings[0]?.id ?? '');
  const [qty, setQty] = useState(1);
  const serving = food.servings.find((s) => s.id === servingId);
  const n = nutrientsFor(food, (serving?.grams ?? 0) * qty);
  const source = [
    food.isCustom ? strings.fuel.sources.custom : strings.fuel.sources[food.source ?? ''],
    food.isApprox ? strings.fuel.approx : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.body}>
      <Text variant="label" color="ink2">
        {strings.fuel.serving}
      </Text>
      <ChipRow>
        {food.servings.map((s) => (
          <Chip
            key={s.id}
            role="radio"
            label={s.label}
            selected={s.id === servingId}
            onPress={() => setServingId(s.id)}
          />
        ))}
      </ChipRow>
      <Text variant="label" color="ink2">
        {strings.fuel.quantity}
      </Text>
      <Stepper
        value={qty}
        onChange={setQty}
        step={0.5}
        min={0.5}
        max={20}
        format={formatQty}
        accessibilityLabel={strings.fuel.quantity}
      />
      <View style={styles.readout}>
        <DotNumber value={formatQty(n.proteinG)} size={40} />
        <Text variant="label" color="ink2">
          {strings.fuel.gProtein}
        </Text>
        {macros && n.kcal != null ? (
          <Text variant="caption" color="ink2">
            {`· ${n.kcal} ${strings.fuel.macros.kcal}`}
          </Text>
        ) : null}
      </View>
      {source ? (
        <Text variant="caption" color="ink2">
          {source}
        </Text>
      ) : null}
      <Button
        label={strings.fuel.add}
        tone="proteinTile"
        onTone="onTile"
        disabled={!serving}
        onPress={() => serving && onAdd(serving.id, qty)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
});
