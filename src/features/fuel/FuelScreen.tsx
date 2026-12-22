import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  bySlot,
  formatQty,
  MEAL_SLOTS,
  type MealSlot,
  slotForHour,
  proteinLeft,
  sumNutrients,
  wholeGrams,
} from '@/domain/fuel';
import { useSettings } from '@/features/settings/repo';
import { useNow } from '@/features/train/useNow';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { BentoCol, BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { LavaFill } from '@/ui/LavaFill';
import { Screen } from '@/ui/Screen';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Stepper } from '@/ui/Stepper';
import { Sticker } from '@/ui/Sticker';
import { Headline, Text } from '@/ui/Text';
import { UndoBar, type UndoState, undoState } from '@/ui/UndoBar';
import { useGoalSticker } from '@/ui/useGoalSticker';
import type { DayKey } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { attempt, done } from './attempt';
import { DayHeader } from './components/DayHeader';
import { entryTitle, MealSection } from './components/MealSection';
import { type QuickProtein, QuickProteinForm } from './components/QuickProteinForm';
import { type QuickAction, QuickAddTiles } from './QuickAddTiles';
import {
  addWater,
  type EntryRow,
  logQuickFood,
  logQuickProtein,
  saveMealFromEntries,
  setEntryDeleted,
  setWaterDeleted,
  undoLastWater,
  useDayEntries,
  useDayWater,
  useGoalsOn,
} from './repo';

const WATER_STEPS = [250, 500] as const;
/** Same rule as the Today water tile: the number moves into the water once it is high. */
const WATER_SWITCH = 0.44;

/** Fuel: the protein lava lamp, quick adds, macros (optional), water, and the day's five meals. */
export function FuelScreen() {
  const { c } = useTheme();
  const today = useToday();
  const [picked, setPicked] = useState<DayKey | null>(null);
  // never a future day, and "today" follows the clock past midnight
  const day = picked && picked < today ? picked : today;
  // through useNow: the React Compiler would freeze a bare `new Date()` at mount, and dinner would
  // be logged to breakfast on a tab that stays open all day
  const slot = slotForHour(new Date(useNow(60_000)).getHours());

  const { settings } = useSettings();
  const { entries, loaded, fresh } = useDayEntries(day);
  const waterMl = useDayWater(day);
  const { goalsOn, loaded: goalsLoaded } = useGoalsOn();
  const goals = goalsOn(day);
  const totals = sumNutrients(entries);
  const slots = bySlot(entries);

  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  const offerUndo = (message: string, run: () => void) =>
    setUndo(undoState(message, () => attempt(run)));

  const quickSheet = useRef<SheetRef>(null);
  const waterSheet = useRef<SheetRef>(null);
  const mealSheet = useRef<SheetRef>(null);
  const [mealSlot, setMealSlot] = useState<MealSlot>(slot);
  const [mealName, setMealName] = useState('');
  const [waterCustom, setWaterCustom] = useState(300);

  const openAdd = useCallback(
    (s: MealSlot) => router.push({ pathname: '/fuel/add', params: { day, slot: s } }),
    [day],
  );

  function onQuick(action: QuickAction) {
    if (action === 'search') return openAdd(slot);
    if (action === 'protein') return quickSheet.current?.present();
    const id = attempt(() => logQuickFood(action, day, slot));
    if (!id) return;
    haptics.pour();
    offerUndo(strings.fuel.added(strings.fuel.quickDone[action]), () =>
      setEntryDeleted([id], true),
    );
  }

  function onQuickProtein(q: QuickProtein) {
    quickSheet.current?.dismiss();
    const id = attempt(() => logQuickProtein({ day, ...q }));
    if (!id) return;
    haptics.pour();
    offerUndo(strings.fuel.added(`${q.proteinG} ${strings.units.g}`), () =>
      setEntryDeleted([id], true),
    );
  }

  function onWater(ml: number) {
    const id = attempt(() => addWater(day, ml));
    if (!id) return;
    haptics.pour();
    offerUndo(strings.fuel.added(`${ml} ${strings.units.ml}`), () => setWaterDeleted(id, true));
  }

  const onDelete = useCallback((e: EntryRow) => {
    if (!done(() => setEntryDeleted([e.id], true))) return;
    setUndo(
      undoState(strings.fuel.deleted(entryTitle(e)), () =>
        attempt(() => setEntryDeleted([e.id], false)),
      ),
    );
  }, []);

  const onSave = useCallback((s: MealSlot) => {
    setMealSlot(s);
    setMealName('');
    mealSheet.current?.present();
  }, []);

  function saveMeal() {
    const ids = slots[mealSlot].map((e) => e.id);
    if (!mealName.trim()) return;
    mealSheet.current?.dismiss();
    if (attempt(() => saveMealFromEntries(mealName, ids))) haptics.success();
  }

  const protein = totals.proteinG;
  const goal = goals.proteinGoalG;
  const level = goal > 0 ? protein / goal : 0;
  const left = proteinLeft(protein, goal);
  const goalSticker = useGoalSticker(
    day,
    wholeGrams(protein),
    Math.round(goal),
    fresh && goalsLoaded,
  );
  const macros = [
    [strings.fuel.macros.kcal, totals.kcal],
    [strings.fuel.macros.carbs, totals.carbsG],
    [strings.fuel.macros.fat, totals.fatG],
  ] as const;
  const waterGoal = goals.waterGoalMl;
  const waterLevel = waterGoal > 0 ? waterMl / waterGoal : 0;
  const submerged = waterLevel >= WATER_SWITCH;
  const waterInk = submerged ? 'onWater' : 'onTile';

  return (
    <Screen
      overlay={
        <>
          <Sheet ref={quickSheet} title={strings.fuel.quickSheet}>
            <QuickProteinForm
              // not the slot too: it follows the clock, and a half-typed amount must survive that
              key={day}
              initialSlot={slot}
              onSubmit={onQuickProtein}
              textInput={BottomSheetTextInput}
            />
          </Sheet>
          <Sheet ref={waterSheet} title={strings.fuel.waterSheet}>
            <View style={styles.sheet}>
              <Text variant="label" color="ink2">
                {strings.fuel.waterCustom}
              </Text>
              <Stepper
                value={waterCustom}
                onChange={setWaterCustom}
                step={50}
                min={50}
                max={3000}
                unit={strings.units.ml}
                accessibilityLabel={strings.fuel.waterCustom}
              />
              <Button
                label={strings.fuel.add}
                tone="waterTile"
                onTone="onTile"
                onPress={() => {
                  waterSheet.current?.dismiss();
                  onWater(waterCustom);
                }}
              />
              <Button
                label={strings.fuel.waterUndoLast}
                tone="tile"
                onTone="ink"
                disabled={waterMl <= 0}
                onPress={() => {
                  waterSheet.current?.dismiss();
                  const id = attempt(() => undoLastWater(day));
                  if (id) offerUndo(strings.fuel.waterUndoLast, () => setWaterDeleted(id, false));
                }}
              />
            </View>
          </Sheet>
          <Sheet ref={mealSheet} title={strings.fuel.saveMealTitle}>
            <View style={styles.sheet}>
              <Field
                label={strings.fuel.mealName}
                placeholder={strings.fuel.mealNamePlaceholder}
                value={mealName}
                onChangeText={setMealName}
                maxLength={40}
                returnKeyType="done"
                onSubmitEditing={saveMeal}
                input={BottomSheetTextInput}
              />
              <Button label={strings.common.save} disabled={!mealName.trim()} onPress={saveMeal} />
            </View>
          </Sheet>
          <UndoBar state={undo} onDone={clearUndo} />
        </>
      }
    >
      <View style={styles.top}>
        <DayHeader day={day} today={today} onChange={setPicked} />
      </View>
      <View style={styles.header}>
        <Headline>
          {!loaded || !goalsLoaded
            ? strings.tabs.fuel
            : left > 0
              ? strings.fuel.title(left)
              : strings.fuel.goalMet}
        </Headline>
      </View>

      <BentoRow>
        <BentoTile
          tone="proteinTile"
          rows={4}
          clip
          accessibilityLabel={`${strings.today.protein} ${Math.round(protein)} ${strings.fuel.goal(goal)}`}
        >
          <LavaFill level={level} color={c.lava} blobs={3} />
          {/* a full tile covers its own label: 4 rows and 2 rows fill to it at different levels */}
          <Text variant="label" color={level > 0.94 ? 'onLava' : 'onTile2'}>
            {strings.today.protein}
          </Text>
          {goalSticker ? (
            <Sticker
              label={strings.stickers.goalMet}
              tilt={-6}
              slap={goalSticker === 'slap'}
              style={styles.sticker}
            />
          ) : null}
          <View style={styles.bottom}>
            <DotNumber
              value={Math.round(protein)}
              // three digits at 1.3× font scale still fit the half-width tile
              size={protein >= 100 ? 64 : 72}
              color={level > 0.4 ? 'onLava' : 'onTile'}
            />
            <Text variant="label" color={level > 0.4 ? 'onLava' : 'onTile'}>
              {strings.fuel.goal(goal)}
            </Text>
          </View>
        </BentoTile>
        <QuickAddTiles onPick={onQuick} />
      </BentoRow>

      {settings.macros ? (
        <BentoTile
          accessibilityLabel={macros.map(([l, v]) => `${l} ${Math.round(v ?? 0)}`).join(', ')}
        >
          <View style={styles.macros}>
            {macros.map(([label, value]) => (
              <View key={label} style={styles.macro}>
                <Text variant="label" color="onTile2">
                  {label}
                </Text>
                <DotNumber value={Math.round(value ?? 0)} size={28} color="onTile" />
              </View>
            ))}
          </View>
        </BentoTile>
      ) : null}

      <BentoRow>
        <BentoTile
          tone="waterTile"
          rows={2}
          clip
          onPress={() => waterSheet.current?.present()}
          accessibilityLabel={`${strings.fuel.water} ${formatQty(waterMl / 1000)} ${strings.fuel.waterOf(formatQty(waterGoal / 1000))}`}
        >
          <LavaFill
            level={waterLevel}
            color={c.water}
            surfaceColor={c.waterSurface}
            sheenColor={c.waterSheen}
            blobs={0}
          />
          <Text variant="label" color={waterLevel > 0.89 ? 'onWater' : 'onTile2'}>
            {strings.fuel.water}
          </Text>
          <View style={[submerged ? styles.bottom : styles.underLabel, styles.inline]}>
            <DotNumber value={(waterMl / 1000).toFixed(1)} size={38} color={waterInk} />
            <Text variant="label" color={waterInk}>
              {strings.fuel.waterOf(formatQty(waterGoal / 1000))}
            </Text>
          </View>
        </BentoTile>
        <BentoCol>
          {WATER_STEPS.map((ml) => (
            <BentoTile
              key={ml}
              tone="waterTile"
              accessibilityLabel={strings.fuel.waterAdd(ml)}
              onPress={() => onWater(ml)}
            >
              <Text variant="title" color="onTile" style={styles.bottom}>
                {strings.fuel.waterAdd(ml)}
              </Text>
            </BentoTile>
          ))}
        </BentoCol>
      </BentoRow>

      <Text variant="label" color="ink2" style={styles.section} accessibilityRole="header">
        {strings.fuel.meals}
      </Text>
      {loaded && !entries.length ? (
        <EmptyState note={strings.fuel.emptyDay} onPress={() => openAdd(slot)} />
      ) : (
        MEAL_SLOTS.map((s) => (
          <MealSection
            key={s}
            slot={s}
            entries={slots[s]}
            macros={settings.macros}
            onAdd={openAdd}
            onSave={onSave}
            onDelete={onDelete}
          />
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: space.xs },
  header: { marginBottom: space.xs },
  bottom: { marginTop: 'auto' },
  underLabel: { marginTop: space.xs },
  inline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  sticker: { position: 'absolute', top: 30, right: 6 },
  section: { marginTop: space.md },
  sheet: { gap: space.md },
  macros: { flexDirection: 'row', justifyContent: 'space-between' },
  macro: { gap: 2 },
});
