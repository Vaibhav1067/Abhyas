/**
 * Fuel logic (spec §7.3): nutrients at log time, the "2 eggs" parser, food search, day totals and
 * history stats. Pure functions; the DB lives in features/fuel.
 */
import { z } from 'zod';

import { addDays, type DayKey } from '@/utils/dates';

export const MEAL_SLOTS = ['breakfast', 'lunch', 'snacks', 'dinner', 'post_workout'] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

/** The slot a meal logged at this local hour most likely belongs to (post-workout is never a guess). */
export function slotForHour(hour: number): MealSlot {
  if (hour >= 4 && hour < 11) return 'breakfast';
  if (hour >= 11 && hour < 16) return 'lunch';
  if (hour >= 16 && hour < 19) return 'snacks';
  return 'dinner';
}

export type Per100 = {
  proteinPer100g: number;
  kcalPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
};

export type Nutrients = {
  proteinG: number;
  kcal: number | null;
  carbsG: number | null;
  fatG: number | null;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** What `grams` of a food holds; stored on the entry so later edits to the food never rewrite history. */
export function nutrientsFor(food: Per100, grams: number): Nutrients {
  const g = Math.max(0, grams);
  const of = (per100: number | null) => (per100 == null ? null : (per100 * g) / 100);
  const kcal = of(food.kcalPer100g);
  const carbs = of(food.carbsPer100g);
  const fat = of(food.fatPer100g);
  return {
    proteinG: round1(food.proteinPer100g * (g / 100)),
    kcal: kcal == null ? null : Math.round(kcal),
    carbsG: carbs == null ? null : round1(carbs),
    fatG: fat == null ? null : round1(fat),
  };
}

/* ------------------------------------------------------------------ units & servings */

/** Unit words a user may type, by canonical unit. Serving labels use the canonical word. */
const UNIT_WORDS: Record<string, string[]> = {
  g: ['g', 'gm', 'gms', 'gram', 'grams', 'gr'],
  ml: ['ml', 'mls'],
  scoop: ['scoop', 'scoops'],
  katori: ['katori', 'katoris', 'bowl', 'bowls'],
  cup: ['cup', 'cups'],
  glass: ['glass', 'glasses'],
  slice: ['slice', 'slices'],
  piece: ['piece', 'pieces', 'pc', 'pcs'],
  tbsp: ['tbsp', 'tablespoon', 'tablespoons'],
  handful: ['handful', 'handfuls'],
  plate: ['plate', 'plates'],
};
const UNIT_OF = new Map(
  Object.entries(UNIT_WORDS).flatMap(([unit, words]) => words.map((w) => [w, unit] as const)),
);

/** Canonical unit for a typed word ("gms" → "g", "bowl" → "katori"), or null. */
export const unitOf = (word: string): string | null => UNIT_OF.get(word.toLowerCase()) ?? null;

/** A serving label "<amount> <unit or noun…>": "1 egg", "100 g", "1 katori". */
export function parseServingLabel(label: string): { amount: number; unit: string; rest: string } {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(.*)$/.exec(label);
  if (!m) return { amount: 1, unit: '', rest: label.trim() };
  const rest = m[2].trim();
  const first = rest.split(/\s+/)[0] ?? '';
  return { amount: Number(m[1]), unit: unitOf(first) ?? first.toLowerCase(), rest };
}

/** "1.5", "2", "0.25" — at most 2 decimals, no trailing zeros. */
export const formatQty = (n: number) => String(Math.round(n * 100) / 100);

// abbreviations stay as they are: "2 g", "1.5 tbsp"
const NO_PLURAL = new Set(['g', 'gm', 'gms', 'kg', 'ml', 'l', 'tbsp', 'tsp']);
const plural = (w: string) =>
  NO_PLURAL.has(w.toLowerCase()) || !/^[a-z]+$/i.test(w)
    ? w
    : /(s|x|ch|sh)$/i.test(w)
      ? `${w}es`
      : /[^aeiou]y$/i.test(w)
        ? `${w.slice(0, -1)}ies`
        : `${w}s`;

/** How much was eaten, in the serving's own words: 2 × "1 egg" → "2 eggs", 1.5 × "100 g" → "150 g". */
export function describeAmount(
  quantity: number,
  servingLabel: string | null,
  grams: number | null,
) {
  if (!servingLabel) return grams == null ? '' : `${formatQty(grams)} g`;
  const { amount, rest } = parseServingLabel(servingLabel);
  const total = amount * quantity;
  const [first = '', ...more] = rest.split(/\s+/);
  const noun = total === 1 ? first : plural(first);
  return `${formatQty(total)} ${[noun, ...more].join(' ')}`.trim();
}

/* ------------------------------------------------------------------ search */

/** Lower-case words without punctuation. */
export const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

/** Crude English singular, applied to both sides so "eggs"/"egg", "rotis"/"roti" meet. */
export function singular(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (/(ch|sh|x|ss|o)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
}

export type SearchableFood = { id: string; name: string };

/**
 * Foods whose name has every typed word (as a word prefix, plurals forgiven), best first: exact
 * name, then names starting with the first typed word, then fewest extra words, then list order.
 */
export function searchFoods<T extends SearchableFood>(foods: T[], query: string): T[] {
  const q = words(query).map(singular);
  if (!q.length) return [];
  const scored: { food: T; key: number[] }[] = [];
  foods.forEach((food, i) => {
    const n = words(food.name).map(singular);
    if (!q.every((w) => n.some((nw) => nw.startsWith(w)))) return;
    const exact = n.length === q.length && q.every((w, j) => n[j] === w);
    scored.push({
      food,
      key: [exact ? 0 : 1, n[0].startsWith(q[0]) ? 0 : 1, n.length - q.length, i],
    });
  });
  scored.sort((a, b) => {
    for (let k = 0; k < a.key.length; k++) if (a.key[k] !== b.key[k]) return a.key[k] - b.key[k];
    return 0;
  });
  return scored.map((s) => s.food);
}

/* ------------------------------------------------------------------ parser */

export type ParsedQuery = {
  /** null when no number was typed ("paneer" = 1 default serving) */
  quantity: number | null;
  /** canonical unit ("g", "scoop"), null when none was typed ("2 eggs") */
  unit: string | null;
  /** the food words */
  query: string;
};

const NUM = String.raw`(\d+\/\d+|\d+(?:\.\d+)?|\.\d+)`;
const toNumber = (s: string) => {
  if (s.includes('/')) {
    const [a, b] = s.split('/').map(Number);
    return b ? a / b : NaN;
  }
  return Number(s);
};

/**
 * "2 eggs", "150g paneer", "1.5 scoop whey", "200 ml milk", "2x roti", "1/2 katori dal",
 * "paneer 150 g". A number (with an optional unit right after it) at the start or the end; the rest
 * is the food. Text with no number is all food.
 */
export function parseFoodQuery(text: string): ParsedQuery | null {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/×/g, 'x')
    // "1,000 ml" is a thousands separator; "1,5" is a decimal comma
    .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
    .replace(/,/g, '.');
  // "-2 eggs" is not a food
  if (!t || /^[-+−]/.test(t)) return null;
  const lead = new RegExp(String.raw`^${NUM}\s*(?:x\b\s*)?([a-z]+)?\b\s*(.*)$`).exec(t);
  const trail = new RegExp(String.raw`^(.*?)\s+${NUM}\s*([a-z]+)?$`).exec(t);
  let quantity: number | null = null;
  let unit: string | null = null;
  let food = t;
  if (lead) {
    quantity = toNumber(lead[1]);
    const u = lead[2] ? unitOf(lead[2]) : null;
    unit = u;
    // a word right after the number that isn't a unit is the food ("2 eggs")
    food = u ? lead[3] : [lead[2], lead[3]].filter(Boolean).join(' ');
  } else if (trail && (!trail[3] || unitOf(trail[3]))) {
    quantity = toNumber(trail[2]);
    unit = trail[3] ? unitOf(trail[3]) : null;
    food = trail[1];
  }
  food = food.replace(/^(of|x)\s+/, '').trim();
  if (quantity != null && (!Number.isFinite(quantity) || quantity <= 0)) return null;
  if (!words(food).length) return null;
  return { quantity, unit, query: food };
}

export type ServingLite = { id: string; label: string; grams: number };
export type ParseableFood = SearchableFood & {
  defaultServingId: string | null;
  servings: ServingLite[];
};

export type FoodMatch<F extends ParseableFood = ParseableFood> = {
  food: F;
  serving: ServingLite;
  quantity: number;
  grams: number;
};

/** Most servings one entry may log, and its heaviest weight: guards typos like "99999 eggs". */
export const MAX_SERVINGS = 20;
export const MAX_ENTRY_GRAMS = 3000;

/** The serving to use for a unit: one whose label is in that unit; for "g"/"ml" any gram/ml serving. */
function servingFor(food: ParseableFood, unit: string | null): ServingLite | undefined {
  const byDefault = food.servings.find((s) => s.id === food.defaultServingId) ?? food.servings[0];
  if (!unit) return byDefault;
  const inUnit = (u: string) => food.servings.find((s) => parseServingLabel(s.label).unit === u);
  const found = inUnit(unit);
  if (found) return found;
  // no ml serving: count a millilitre as a gram (water-like dals, curries)
  if (unit === 'ml') return inUnit('g');
  // "2 pcs egg": a piece is one of a count-noun default ("1 egg", "1 roti"), not a measure
  if (unit === 'piece' && byDefault && !unitOf(parseServingLabel(byDefault.label).unit)) {
    return byDefault;
  }
  return undefined;
}

/**
 * Turns typed text into an entry: the best-matching food that has the typed unit, the serving and
 * the quantity of it. Unknown food, a unit no match has, or nonsense → null (never throws).
 */
export function matchFoodQuery<F extends ParseableFood>(
  foods: F[],
  text: string,
): FoodMatch<F> | null {
  const parsed = parseFoodQuery(text);
  if (!parsed) return null;
  // only the best match: a unit it lacks must not swap in another food ("2 pcs egg" ≠ omelette)
  const [food] = searchFoods(foods, parsed.query);
  if (!food) return null;
  let unit = parsed.unit;
  // "150 paneer" means grams, not 150 servings: a bare number that large is a weight
  if (!unit && (parsed.quantity ?? 0) >= MAX_SERVINGS) unit = 'g';
  const serving = servingFor(food, unit);
  if (!serving || !(serving.grams > 0)) return null;
  const { amount } = parseServingLabel(serving.label);
  if (!(amount > 0)) return null;
  // with a unit, the number counts units ("150 g" = 1.5 × "100 g"); without, servings ("2 eggs")
  const quantity = unit ? (parsed.quantity ?? amount) / amount : (parsed.quantity ?? 1);
  const grams = round1(serving.grams * quantity);
  if (!entryInRange(quantity, grams)) return null;
  return { food, serving, quantity, grams };
}

/** A loggable amount: positive, finite, at most MAX_SERVINGS servings and MAX_ENTRY_GRAMS. */
export const entryInRange = (quantity: number, grams: number) =>
  Number.isFinite(quantity) &&
  Number.isFinite(grams) &&
  quantity > 0 &&
  quantity <= MAX_SERVINGS &&
  grams > 0 &&
  grams <= MAX_ENTRY_GRAMS;

/* ------------------------------------------------------------------ totals & history */

export type EntryLike = Nutrients & { mealSlot: MealSlot };

export function sumNutrients(entries: Nutrients[]): Nutrients {
  const sum = (pick: (e: Nutrients) => number | null) =>
    entries.reduce((acc, e) => acc + (pick(e) ?? 0), 0);
  return {
    proteinG: round1(sum((e) => e.proteinG)),
    kcal: Math.round(sum((e) => e.kcal)),
    carbsG: round1(sum((e) => e.carbsG)),
    fatG: round1(sum((e) => e.fatG)),
  };
}

/** Entries by meal slot, in slot order; every slot present (possibly empty). */
export function bySlot<T extends { mealSlot: MealSlot }>(entries: T[]): Record<MealSlot, T[]> {
  const out = Object.fromEntries(MEAL_SLOTS.map((s) => [s, [] as T[]])) as Record<MealSlot, T[]>;
  for (const e of entries) out[e.mealSlot].push(e);
  return out;
}

/** The `n` days ending on `last`, oldest first. */
export const lastDays = (last: DayKey, n: number): DayKey[] =>
  Array.from({ length: n }, (_, i) => addDays(last, i - n + 1));

/** The whole number shown for a protein total. The nudge keeps a float sum like 119.4999… at 119.5. */
export const wholeGrams = (grams: number) => Math.round(grams + 1e-6);

/** Grams still to eat, in the whole numbers on screen (a goal averaged over days is rounded too). */
export const proteinLeft = (grams: number, goalG: number) =>
  Math.max(0, Math.round(goalG) - wholeGrams(grams));

/** The one "goal met" rule: 119.6 of 120 g reads as 120, so it counts. A 0 goal is never met. */
export const proteinMet = (grams: number, goalG: number) =>
  goalG > 0 && proteinLeft(grams, goalG) === 0;

export type HistoryDay = { day: DayKey; proteinG: number; goalG: number; hit: boolean };

/**
 * Protein per day against that day's own goal (spec §12: a goal change never rewrites past hits).
 * `goalOn` gives the goal that applied on a day.
 */
export function proteinHistory(
  days: DayKey[],
  totals: { day: DayKey; proteinG: number }[],
  goalOn: (day: DayKey) => number,
): HistoryDay[] {
  const byDay = new Map(totals.map((t) => [t.day, t.proteinG]));
  return days.map((day) => {
    const proteinG = round1(byDay.get(day) ?? 0);
    const goalG = goalOn(day);
    return { day, proteinG, goalG, hit: proteinMet(proteinG, goalG) };
  });
}

/** Average over the days that have any food logged (an unlogged day is a gap, not a zero). */
export function averageLogged(history: HistoryDay[]): number | null {
  const logged = history.filter((h) => h.proteinG > 0);
  if (!logged.length) return null;
  return Math.round(logged.reduce((a, h) => a + h.proteinG, 0) / logged.length);
}

export type SourceRow = { foodId: string | null; name: string | null; proteinG: number };

/** The foods that gave the most protein; quick adds (no food) pool into one row with a null id. */
export function topSources(rows: SourceRow[], n = 5): SourceRow[] {
  const pooled = new Map<string, SourceRow>();
  for (const r of rows) {
    const key = r.foodId ?? '';
    const prev = pooled.get(key);
    pooled.set(key, {
      foodId: r.foodId,
      name: prev?.name ?? r.name,
      proteinG: (prev?.proteinG ?? 0) + r.proteinG,
    });
  }
  return [...pooled.values()]
    .map((r) => ({ ...r, proteinG: round1(r.proteinG) }))
    .filter((r) => r.proteinG > 0)
    .sort((a, b) => b.proteinG - a.proteinG)
    .slice(0, n);
}

/* ------------------------------------------------------------------ forms */

export const FOOD_LIMITS = {
  protein: [0.1, 100],
  kcal: [0, 900],
  macro: [0, 100],
  servingGrams: [1, 2000],
  quickProtein: [1, 300],
  waterMl: [10, 3000],
} as const satisfies Record<string, readonly [number, number]>;

const numIn = ([min, max]: readonly [number, number]) =>
  z.string().trim().min(1).transform(Number).pipe(z.number().min(min).max(max));
const optionalNum = (range: readonly [number, number]) => z.union([z.literal(''), numIn(range)]);

/** Custom food, per 100 g, with an optional serving of its own ("1 bowl" = 200 g). */
export const foodFormSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    protein: numIn(FOOD_LIMITS.protein),
    kcal: optionalNum(FOOD_LIMITS.kcal),
    carbs: optionalNum(FOOD_LIMITS.macro),
    fat: optionalNum(FOOD_LIMITS.macro),
    servingLabel: z.string().trim().max(30),
    servingGrams: optionalNum(FOOD_LIMITS.servingGrams),
  })
  // a serving needs both its name and its weight
  .refine((f) => (f.servingLabel === '') === (f.servingGrams === ''), {
    path: ['servingGrams'],
  })
  // "0 bowl" would divide by zero; "100 g" already exists on every food
  .refine(
    (f) => {
      if (!f.servingLabel) return true;
      const label = servingLabelFrom(f.servingLabel);
      const { amount, unit } = parseServingLabel(label);
      return amount > 0 && Number.isFinite(amount) && !(unit === 'g' && amount === 100);
    },
    { path: ['servingLabel'] },
  );
export type FoodFormInput = z.input<typeof foodFormSchema>;
export type FoodForm = z.output<typeof foodFormSchema>;

export type FoodInput = {
  name: string;
  proteinPer100g: number;
  kcalPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  /** besides the "100 g" every food has */
  serving: { label: string; grams: number } | null;
};

export function foodFromForm(f: FoodForm): FoodInput {
  const opt = (v: number | '') => (v === '' ? null : v);
  return {
    name: f.name,
    proteinPer100g: f.protein,
    kcalPer100g: opt(f.kcal),
    carbsPer100g: opt(f.carbs),
    fatPer100g: opt(f.fat),
    serving: f.servingLabel
      ? { label: servingLabelFrom(f.servingLabel), grams: f.servingGrams as number }
      : null,
  };
}

/** A serving name as typed ("bowl") becomes a label in the parser's shape ("1 bowl"). */
export const servingLabelFrom = (typed: string) =>
  /^\d/.test(typed.trim()) ? typed.trim() : `1 ${typed.trim()}`;

export const GRAM_SERVING_LABEL = '100 g';
