import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { CaretRight, Plus } from 'phosphor-react-native';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  bySlot,
  formatQty,
  MEAL_SLOTS,
  type MealSlot,
  slotForHour,
  sumNutrients,
  wholeGrams,
} from '@/domain/fuel';
import { useSettings } from '@/features/settings/repo';
import { useNow } from '@/features/train/useNow';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { DotNumber } from '@/ui/DotNumber';
import { Field } from '@/ui/Field';
import { LavaFill } from '@/ui/LavaFill';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Stepper } from '@/ui/Stepper';
import { Sticker } from '@/ui/Sticker';
import { Text } from '@/ui/Text';
import { UndoBar, type UndoState, undoState } from '@/ui/UndoBar';
import { useGoalSticker } from '@/ui/useGoalSticker';
import type { DayKey } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { attempt, done } from './attempt';
import { DayTitle } from './components/DayHeader';
import { entryTitle, MealSection } from './components/MealSection';
import { type QuickProtein, QuickProteinForm } from './components/QuickProteinForm';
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

const QUICK_FOODS = ['eggs', 'whey'] as const;
const WATER_STEPS = [250, 500] as const;
/** share of the tile above which the liquid is behind the number, and behind the label */
const UNDER = 0.4;
const COVERED = 0.94;

/** A quiet one-tap add; the liquid that follows is the show. */
function Quick({ label, onPress }: { label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <PressableScale
      haptic
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: c.tile }]}
    >
      <Text style={styles.chipText}>{label}</Text>
    </PressableScale>
  );
}

/** Fuel: the day's protein and water as two containers (tap one for an amount), then what was eaten. */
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
  const { entries, fresh } = useDayEntries(day);
  const { ml: waterMl, fresh: waterFresh } = useDayWater(day);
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

  const openAdd = () => router.push({ pathname: '/fuel/add', params: { day, slot } });

  function onQuickFood(food: (typeof QUICK_FOODS)[number]) {
    const id = attempt(() => logQuickFood(food, day, slot));
    if (!id) return;
    haptics.pour();
    offerUndo(strings.fuel.added(strings.fuel.quickDone[food]), () => setEntryDeleted([id], true));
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
  const litres = (waterMl / 1000).toFixed(1);
  const waterOf = strings.fuel.waterOf(formatQty(waterGoal / 1000));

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
      <DayTitle day={day} today={today} onChange={setPicked} />

      <BentoRow>
        <BentoTile
          tone="proteinTile"
          rows={4}
          clip
          onPress={() => quickSheet.current?.present()}
          accessibilityLabel={`${strings.today.protein} ${Math.round(protein)} ${strings.fuel.goal(goal)}, ${strings.fuel.quickSheet}`}
        >
          <LavaFill
            level={level}
            color={c.lava}
            blobs={3}
            pours={fresh && goalsLoaded && 'powder'}
          />
          <Text variant="label" color={level > COVERED ? 'onLava' : 'onTile2'}>
            {strings.today.protein}
          </Text>
          <Plus
            size={18}
            weight="bold"
            color={level > COVERED ? c.onLava : c.onTile2}
            style={styles.plus}
          />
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
              color={level > UNDER ? 'onLava' : 'onTile'}
            />
            <Text variant="label" color={level > UNDER ? 'onLava' : 'onTile'}>
              {strings.fuel.goal(goal)}
            </Text>
          </View>
        </BentoTile>
        <BentoTile
          tone="waterTile"
          rows={4}
          clip
          onPress={() => waterSheet.current?.present()}
          accessibilityLabel={`${strings.fuel.water} ${litres} ${waterOf}, ${strings.fuel.waterSheet}`}
        >
          <LavaFill
            level={waterLevel}
            color={c.water}
            surfaceColor={c.waterSurface}
            sheenColor={c.waterSheen}
            blobs={0}
            pours={waterFresh && goalsLoaded}
          />
          <Text variant="label" color={waterLevel > COVERED ? 'onWater' : 'onTile2'}>
            {strings.fuel.water}
          </Text>
          <Plus
            size={18}
            weight="bold"
            color={waterLevel > COVERED ? c.onWater : c.onTile2}
            style={styles.plus}
          />
          <View style={styles.bottom}>
            <DotNumber value={litres} size={64} color={waterLevel > UNDER ? 'onWater' : 'onTile'} />
            <Text variant="label" color={waterLevel > UNDER ? 'onWater' : 'onTile'}>
              {waterOf}
            </Text>
          </View>
        </BentoTile>
      </BentoRow>

      <View style={styles.quick}>
        {QUICK_FOODS.map((food) => (
          <Quick key={food} label={strings.fuel.quick[food]} onPress={() => onQuickFood(food)} />
        ))}
        {WATER_STEPS.map((ml) => (
          <Quick key={ml} label={strings.fuel.waterAdd(ml)} onPress={() => onWater(ml)} />
        ))}
      </View>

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

      <Button label={strings.fuel.addFood} onPress={openAdd} style={styles.add} />

      {MEAL_SLOTS.filter((s) => slots[s].length).map((s) => (
        <MealSection
          key={s}
          slot={s}
          entries={slots[s]}
          macros={settings.macros}
          onSave={onSave}
          onDelete={onDelete}
        />
      ))}

      <PressableScale
        accessibilityLabel={strings.fuel.history}
        onPress={() => router.push('/fuel/history')}
        style={styles.history}
      >
        <Text variant="verb" color="ink2">
          {strings.fuel.history}
        </Text>
        <CaretRight size={18} weight="bold" color={c.ink2} />
      </PressableScale>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bottom: { marginTop: 'auto' },
  plus: { position: 'absolute', top: 11, right: 12 },
  sticker: { position: 'absolute', top: 36, right: 6 },
  quick: { flexDirection: 'row', gap: bento.gap },
  chip: {
    flex: 1,
    minHeight: 52,
    borderRadius: 16,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { textAlign: 'center' },
  add: { marginTop: space.sm },
  history: {
    minHeight: 48,
    marginTop: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheet: { gap: space.md },
  macros: { flexDirection: 'row', justifyContent: 'space-between' },
  macro: { gap: 2 },
});
