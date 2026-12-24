import { CaretDown, CaretUp } from 'phosphor-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MEAL_SLOTS, type MealSlot } from '@/domain/fuel';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Chip, ChipRow } from '@/ui/Choice';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** The meal it goes to, on one line: the clock guesses it right most days. A tap shows all five. */
export function SlotPicker({
  value,
  onChange,
}: {
  value: MealSlot;
  onChange: (s: MealSlot) => void;
}) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const Caret = open ? CaretUp : CaretDown;
  return (
    <View>
      <PressableScale
        haptic
        accessibilityLabel={`${strings.fuel.slot}: ${strings.fuel.slots[value]}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.line}
      >
        <Text variant="label" color="ink2" style={styles.label}>
          {strings.fuel.slot}
        </Text>
        <Text variant="verb">{strings.fuel.slots[value]}</Text>
        <Caret size={16} weight="bold" color={c.ink2} />
      </PressableScale>
      {open ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={strings.fuel.slot}>
          <ChipRow>
            {MEAL_SLOTS.map((s) => (
              <Chip
                key={s}
                role="radio"
                label={strings.fuel.slots[s]}
                selected={s === value}
                onPress={() => {
                  onChange(s);
                  setOpen(false);
                }}
              />
            ))}
          </ChipRow>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  label: { flex: 1 },
});
