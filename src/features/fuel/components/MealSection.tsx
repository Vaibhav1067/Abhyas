import { BookmarkSimple, Plus, Trash } from 'phosphor-react-native';
import { memo, type ReactNode } from 'react';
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

function IconButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <PressableScale
      haptic
      hitSlop={8}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.icon, { backgroundColor: c.tile }]}
    >
      {children}
    </PressableScale>
  );
}

type Props = {
  slot: MealSlot;
  entries: EntryRow[];
  macros: boolean;
  onAdd: (slot: MealSlot) => void;
  onSave: (slot: MealSlot) => void;
  onDelete: (entry: EntryRow) => void;
};

/** One meal slot: its label and total, add / save-as-meal buttons, and the entries (swipe to delete). */
export const MealSection = memo(function MealSection({
  slot,
  entries,
  macros,
  onAdd,
  onSave,
  onDelete,
}: Props) {
  const { c } = useTheme();
  const name = strings.fuel.slots[slot];
  const total = Math.round(sumNutrients(entries).proteinG);
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="label" color="ink2" accessibilityRole="header" style={styles.label}>
          {strings.fuel.slotTotal(name, String(total))}
        </Text>
        {entries.some((e) => e.foodId) ? (
          <IconButton label={strings.fuel.saveAsMeal(name)} onPress={() => onSave(slot)}>
            <BookmarkSimple size={18} weight="bold" color={c.ink} />
          </IconButton>
        ) : null}
        <IconButton label={strings.fuel.addTo(name)} onPress={() => onAdd(slot)}>
          <Plus size={18} weight="bold" color={c.ink} />
        </IconButton>
      </View>
      {entries.length ? (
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
              actions={[
                { icon: Trash, label: strings.fuel.deleteEntry, onPress: () => onDelete(e) },
              ]}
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
      ) : (
        <PressableScale
          accessibilityLabel={strings.fuel.addTo(name)}
          onPress={() => onAdd(slot)}
          style={styles.empty}
        >
          <Text variant="caption" color="ink2">
            {strings.fuel.emptySlot}
          </Text>
        </PressableScale>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  section: { marginTop: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  label: { flex: 1 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  grams: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  empty: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 2 },
});
