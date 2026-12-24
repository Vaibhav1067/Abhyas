import { type Icon, PencilSimple, Star } from 'phosphor-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatQty, nutrientsFor } from '@/domain/fuel';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Choice';
import { DotNumber } from '@/ui/DotNumber';
import { PressableScale } from '@/ui/PressableScale';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';

import type { FoodRow } from '../repo';

/** Pick a serving and how many; the protein updates as you go. Also stars and edits the food. */
export function ServingPicker({
  food,
  macros,
  onAdd,
  onFavourite,
  onEdit,
}: {
  food: FoodRow;
  macros: boolean;
  onAdd: (servingId: string, quantity: number) => void;
  onFavourite: () => void;
  /** only your own foods can be edited */
  onEdit?: () => void;
}) {
  const { c } = useTheme();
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
  const icon = (Glyph: Icon, color: string) => <Glyph size={22} weight="bold" color={color} />;
  return (
    <View style={styles.body}>
      <View accessibilityRole="radiogroup" accessibilityLabel={strings.fuel.serving}>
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
      </View>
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
      <Button
        label={strings.fuel.add}
        tone="proteinTile"
        onTone="onTile"
        disabled={!serving}
        onPress={() => serving && onAdd(serving.id, qty)}
      />
      <View style={styles.foot}>
        <Text variant="caption" color="ink2" style={styles.source}>
          {source}
        </Text>
        {onEdit ? (
          <PressableScale
            accessibilityLabel={strings.fuel.editFood(food.name)}
            onPress={onEdit}
            style={styles.icon}
          >
            {icon(PencilSimple, c.ink2)}
          </PressableScale>
        ) : null}
        <PressableScale
          haptic
          accessibilityRole="checkbox"
          accessibilityState={{ checked: food.isFavorite }}
          accessibilityLabel={
            food.isFavorite
              ? strings.fuel.unfavourite(food.name)
              : strings.fuel.favourite(food.name)
          }
          onPress={onFavourite}
          style={styles.icon}
        >
          {icon(Star, food.isFavorite ? c.accent : c.ink2)}
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  foot: { flexDirection: 'row', alignItems: 'center' },
  source: { flex: 1 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
