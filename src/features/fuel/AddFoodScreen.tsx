import { router, useLocalSearchParams } from 'expo-router';
import { PencilSimple, Plus, Star, Trash } from 'phosphor-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isDayKey } from '@/domain/goals';
import {
  describeAmount,
  formatQty,
  MEAL_SLOTS,
  type MealSlot,
  matchFoodQuery,
  nutrientsFor,
  parseFoodQuery,
  searchFoods,
  slotForHour,
} from '@/domain/fuel';
import { BackHeader } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { Row, Separator } from '@/ui/HairlineList';
import { PressableScale } from '@/ui/PressableScale';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { UndoBar, type UndoState, undoState } from '@/ui/UndoBar';
import { useToday } from '@/utils/useToday';

import { attempt, done } from './attempt';
import { SlotPicker } from './components/SlotPicker';
import { ServingPicker } from './components/ServingPicker';
import {
  type FoodRow,
  logFood,
  logSavedMeal,
  type SavedMeal,
  setEntryDeleted,
  setFavorite,
  setMealDeleted,
  useFoods,
  useRecentFoodIds,
  useSavedMeals,
} from './repo';

type Item =
  | { kind: 'header'; key: string; title: string }
  | { kind: 'meal'; key: string; meal: SavedMeal }
  | { kind: 'food'; key: string; food: FoodRow };

const header = (title: string): Item => ({ kind: 'header', key: `h-${title}`, title });
const foodItems = (section: string, foods: FoodRow[]): Item[] =>
  foods.map((food) => ({ kind: 'food', key: `${section}-${food.id}`, food }));

/** Rules between rows, not under a section label. */
const RowSeparator = ({
  leadingItem,
  trailingItem,
}: {
  leadingItem?: Item;
  trailingItem?: Item;
}) => (leadingItem?.kind === 'header' || trailingItem?.kind === 'header' ? null : <Separator />);

function FoodRowView({ food, onPick }: { food: FoodRow; onPick: (food: FoodRow) => void }) {
  const { c } = useTheme();
  const per100 = strings.fuel.per100(formatQty(food.proteinPer100g));
  return (
    <Row
      title={food.name}
      subtitle={food.isApprox ? `${per100} · ${strings.fuel.approx}` : per100}
      onPress={() => onPick(food)}
      trailing={
        <View style={styles.trailing}>
          {food.isCustom ? (
            <PressableScale
              hitSlop={8}
              accessibilityLabel={strings.fuel.editFood(food.name)}
              onPress={() => router.push({ pathname: '/fuel/food', params: { id: food.id } })}
              style={styles.iconBtn}
            >
              <PencilSimple size={20} weight="bold" color={c.ink2} />
            </PressableScale>
          ) : null}
          <PressableScale
            haptic
            hitSlop={8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: food.isFavorite }}
            accessibilityLabel={
              food.isFavorite
                ? strings.fuel.unfavourite(food.name)
                : strings.fuel.favourite(food.name)
            }
            onPress={() => attempt(() => setFavorite(food.id, !food.isFavorite))}
            style={styles.iconBtn}
          >
            <Star size={20} weight="bold" color={food.isFavorite ? c.accent : c.ink2} />
          </PressableScale>
        </View>
      }
    />
  );
}

/** Add food: type "2 eggs" or search, saved meals / favourites / recent on top, then every food. */
export function AddFoodScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ day?: string; slot?: string }>();
  const today = useToday();
  // a stale or hand-made link can't log into the future or a bad day
  const day = params.day && isDayKey(params.day) && params.day <= today ? params.day : today;
  const [slot, setSlot] = useState<MealSlot>(
    MEAL_SLOTS.includes(params.slot as MealSlot)
      ? (params.slot as MealSlot)
      : slotForHour(new Date().getHours()),
  );
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<FoodRow | null>(null);
  const sheet = useRef<SheetRef>(null);
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  const { settings } = useSettings();
  const { foods, loaded } = useFoods();
  const recentIds = useRecentFoodIds();
  const meals = useSavedMeals();

  const match = useMemo(() => (query.trim() ? matchFoodQuery(foods, query) : null), [foods, query]);
  // "150g paneer" → a new food called "paneer"
  const newFoodName = parseFoodQuery(query)?.query ?? query.trim();
  const items = useMemo<Item[]>(() => {
    if (query.trim()) {
      // "2 eggs" lists eggs, not foods with a 2 in their name
      const found = searchFoods(foods, parseFoodQuery(query)?.query ?? query);
      return found.length ? [header(strings.fuel.results), ...foodItems('r', found)] : [];
    }
    const byId = new Map(foods.map((f) => [f.id, f]));
    const recent = recentIds.flatMap((id) => byId.get(id) ?? []);
    const favs = foods.filter((f) => f.isFavorite);
    return [
      ...(meals.length
        ? [
            header(strings.fuel.savedMeals),
            ...meals.map((meal): Item => ({ kind: 'meal', key: `m-${meal.id}`, meal })),
          ]
        : []),
      ...(favs.length ? [header(strings.fuel.favourites), ...foodItems('f', favs)] : []),
      ...(recent.length ? [header(strings.fuel.recent), ...foodItems('n', recent)] : []),
      ...(foods.length ? [header(strings.fuel.allFoods), ...foodItems('a', foods)] : []),
    ];
  }, [foods, query, recentIds, meals]);

  function added(message: string, ids: string[]) {
    haptics.pour();
    setUndo(
      undoState(strings.fuel.added(message), () => attempt(() => setEntryDeleted(ids, true))),
    );
  }

  function addMatch() {
    if (!match) return;
    const id = attempt(() =>
      logFood({
        day,
        mealSlot: slot,
        foodId: match.food.id,
        servingId: match.serving.id,
        quantity: match.quantity,
      }),
    );
    if (!id) return;
    setQuery('');
    added(
      `${match.food.name} · ${describeAmount(match.quantity, match.serving.label, match.grams)}`,
      [id],
    );
  }

  const onPick = useCallback((food: FoodRow) => {
    setPicked(food);
    sheet.current?.present();
  }, []);

  function onMeal(meal: SavedMeal) {
    const ids = attempt(() => logSavedMeal(meal.id, day, slot));
    if (ids?.length) added(meal.name, ids);
  }

  function onDeleteMeal(meal: SavedMeal) {
    if (!done(() => setMealDeleted(meal.id, true))) return;
    setUndo(
      undoState(strings.fuel.deleted(meal.name), () =>
        attempt(() => setMealDeleted(meal.id, false)),
      ),
    );
  }

  const renderItem = ({ item }: { item: Item }) => {
    if (item.kind === 'header') {
      return (
        <Text variant="label" color="ink2" accessibilityRole="header" style={styles.header}>
          {item.title}
        </Text>
      );
    }
    if (item.kind === 'meal') {
      return (
        <Row
          title={item.meal.name}
          subtitle={strings.fuel.mealItems(item.meal.items)}
          onPress={() => onMeal(item.meal)}
          actions={[
            {
              icon: Trash,
              label: strings.fuel.deleteMeal(item.meal.name),
              onPress: () => onDeleteMeal(item.meal),
            },
          ]}
          trailing={<Plus size={20} weight="bold" color={c.ink} />}
        />
      );
    }
    return <FoodRowView food={item.food} onPick={onPick} />;
  };

  const matchProtein = match ? nutrientsFor(match.food, match.grams).proteinG : 0;

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={items}
        keyExtractor={(i) => i.key}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={RowSeparator}
        initialNumToRender={20}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        ListHeaderComponent={
          <View style={styles.top}>
            <BackHeader title={strings.fuel.addFood} />
            <Field
              label={strings.fuel.searchLabel}
              placeholder={strings.fuel.searchPlaceholder}
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={addMatch}
              returnKeyType="done"
              autoCorrect={false}
              autoFocus
            />
            <SlotPicker value={slot} onChange={setSlot} />
            {match ? (
              <BentoTile
                tone="proteinTile"
                rows={1}
                onPress={addMatch}
                accessibilityLabel={`${strings.fuel.parsed}: ${match.food.name}, ${describeAmount(match.quantity, match.serving.label, match.grams)}, ${formatQty(matchProtein)} ${strings.fuel.gProtein}`}
              >
                <Text variant="label" color="onTile2">
                  {strings.fuel.parsed}
                </Text>
                <View style={styles.match}>
                  <Text variant="verb" color="onTile" numberOfLines={1} style={styles.matchName}>
                    {`${match.food.name} · ${describeAmount(match.quantity, match.serving.label, match.grams)}`}
                  </Text>
                  <Text variant="verb" color="onTile">
                    {`${formatQty(matchProtein)} ${strings.units.g}`}
                  </Text>
                </View>
              </BentoTile>
            ) : null}
            <PressableScale
              haptic
              accessibilityLabel={strings.fuel.newFood}
              onPress={() => router.push({ pathname: '/fuel/food', params: { name: newFoodName } })}
              style={[styles.newFood, { backgroundColor: c.tile }]}
            >
              <Plus size={18} weight="bold" color={c.ink} />
              <Text variant="verb">{strings.fuel.newFood}</Text>
            </PressableScale>
          </View>
        }
        ListEmptyComponent={
          loaded ? (
            <EmptyState
              note={query.trim() ? strings.fuel.noMatch : strings.fuel.noFoods}
              onPress={() => router.push({ pathname: '/fuel/food', params: { name: newFoodName } })}
            />
          ) : undefined
        }
      />
      <Sheet ref={sheet} title={picked ? `${picked.name}.` : strings.fuel.addFood}>
        {picked ? (
          <ServingPicker
            key={picked.id}
            food={picked}
            macros={settings.macros}
            onAdd={(servingId, quantity) => {
              sheet.current?.dismiss();
              const id = attempt(() =>
                logFood({ day, mealSlot: slot, foodId: picked.id, servingId, quantity }),
              );
              const serving = picked.servings.find((s) => s.id === servingId);
              if (id)
                added(
                  `${picked.name} · ${describeAmount(quantity, serving?.label ?? null, null)}`,
                  [id],
                );
            }}
          />
        ) : null}
      </Sheet>
      <UndoBar state={undo} onDone={clearUndo} overTabBar={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side },
  top: { gap: space.sm, marginBottom: space.xs },
  header: { marginTop: space.md, marginBottom: space.xxs },
  match: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: space.xs },
  matchName: { flex: 1 },
  newFood: {
    minHeight: 48,
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    alignSelf: 'flex-start',
  },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
