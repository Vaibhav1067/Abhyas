import { BookmarkSimple, Trash } from 'phosphor-react-native';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { describeAmount, type MealSlot, sumNutrients } from '@/domain/fuel';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { DotNumber } from '@/ui/DotNumber';
import { HairlineList, Row } from '@/ui/HairlineList';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import type { EntryRow } from '../repo';

/** What an entry is called: its food, the quick-add's own label, or "Quick protein". */
export const entryTitle = (e: EntryRow) => e.foodName ?? e.quickLabel ?? strings.fuel.quickProtein;

function entrySubtitle(e: EntryRow, macros: boolean) {
  const amount = e.foodId ? describeAmount(e.quantity, e.servingLabel, e.grams) : '';
  const kcal = macros && e.kcal != null ? `${e.kcal} ${strings.fuel.macros.kcal}` : '';
  return [amount, kcal].filter(Boolean).join(' · ') || undefined;
}

type Props = {
  slot: MealSlot;
  entries: EntryRow[];
  macros: boolean;
  onSave: (slot: MealSlot) => void;
  onDelete: (entry: EntryRow) => void;
};

/** A meal that has something in it: its name and total, save as a meal, the entries (swipe to delete). */
export const MealSection = memo(function MealSection({
  slot,
  entries,
  macros,
  onSave,
  onDelete,
}: Props) {
  const { c } = useTheme();
  const name = strings.fuel.slots[slot];
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="label" color="ink2" accessibilityRole="header" style={styles.label}>
          {/* one entry says its own grams */}
          {entries.length > 1
            ? strings.fuel.slotTotal(name, Math.round(sumNutrients(entries).proteinG))
            : name}
        </Text>
        {entries.some((e) => e.foodId) ? (
          <PressableScale
            haptic
            accessibilityLabel={strings.fuel.saveAsMeal(name)}
            onPress={() => onSave(slot)}
            style={styles.icon}
          >
            <BookmarkSimple size={20} weight="bold" color={c.ink2} />
          </PressableScale>
        ) : null}
      </View>
      <HairlineList>
        {entries.map((e) => (
          <Row
            key={e.id}
            title={entryTitle(e)}
            subtitle={entrySubtitle(e, macros)}
            accessibilityLabel={[
              entryTitle(e),
              entrySubtitle(e, macros),
              `${Math.round(e.proteinG)} ${strings.fuel.gProtein}`,
            ]
              .filter(Boolean)
              .join(', ')}
            actions={[{ icon: Trash, label: strings.fuel.deleteEntry, onPress: () => onDelete(e) }]}
            trailing={
              <View style={styles.grams}>
                <DotNumber value={Math.round(e.proteinG)} size={24} />
                <Text variant="label" color="ink2">
                  {strings.units.g}
                </Text>
              </View>
            }
          />
        ))}
      </HairlineList>
    </View>
  );
});

const styles = StyleSheet.create({
  section: { marginTop: space.sm },
  header: { minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  label: { flex: 1 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  grams: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
