import type { foods, foodServings } from '../schema';

/**
 * Bundled foods, per 100 g (spec §7.3). Ids are fixed (`seed-food-<slug>`, servings
 * `seed-serving-<slug>-<n>`) so re-seeding after a backup restore never duplicates.
 *
 * Sources:
 * - `USDA FDC` — USDA FoodData Central (SR Legacy) values for the same food.
 * - `NIN ICMR` — the ICMR-NIN Indian food tables (the source IFCT 2017 builds on).
 * - `label` — a typical Indian pack label (whey, soya chunks, milk, cheese slices, protein bars);
 *   brands differ a little, so these are also marked approximate where they vary.
 * - `recipe` — a home dish worked out from a typical recipe's ingredients (USDA / IFCT 2017
 *   raw values); always approximate, because every kitchen differs.
 * Liquids are stored per 100 g; their "100 ml" serving carries the density (milk ≈ 1.03 g/ml).
 */
type Source = 'USDA FDC' | 'NIN ICMR' | 'label' | 'recipe';
type Row = {
  slug: string;
  name: string;
  /** protein, kcal, carbs, fat per 100 g */
  p: number;
  kcal: number;
  c: number;
  f: number;
  source: Source;
  approx?: boolean;
  /** [label, grams]; the first is the default; "100 g" is added to every food */
  servings: [string, number][];
};

const KATORI = 150;

// prettier-ignore
const rows: Row[] = [
  // eggs
  { slug: 'egg', name: 'Egg', p: 12.6, kcal: 155, c: 1.1, f: 10.6, source: 'USDA FDC', servings: [['1 egg', 50]] },
  { slug: 'egg-white', name: 'Egg white', p: 10.9, kcal: 52, c: 0.7, f: 0.2, source: 'USDA FDC', servings: [['1 egg white', 33]] },
  { slug: 'omelette', name: 'Omelette (2 eggs)', p: 10.5, kcal: 158, c: 2, f: 12, source: 'recipe', approx: true, servings: [['1 piece', 120]] },
  { slug: 'egg-bhurji', name: 'Egg bhurji', p: 9, kcal: 145, c: 3.5, f: 10.5, source: 'recipe', approx: true, servings: [['1 katori', 120]] },
  { slug: 'egg-curry', name: 'Egg curry', p: 7, kcal: 116, c: 4, f: 8, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },

  // dairy
  { slug: 'paneer', name: 'Paneer', p: 18.3, kcal: 265, c: 1.2, f: 20.8, source: 'NIN ICMR', approx: true, servings: [['1 piece', 25], ['1 katori', 100]] },
  { slug: 'paneer-bhurji', name: 'Paneer bhurji', p: 11.5, kcal: 200, c: 4, f: 15.5, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'paneer-tikka', name: 'Paneer tikka', p: 14, kcal: 207, c: 4, f: 15, source: 'recipe', approx: true, servings: [['1 piece', 30], ['1 plate', 180]] },
  { slug: 'palak-paneer', name: 'Palak paneer', p: 7, kcal: 147, c: 5, f: 11, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'curd', name: 'Curd (dahi)', p: 3.5, kcal: 61, c: 4.7, f: 3.3, source: 'USDA FDC', servings: [['1 katori', KATORI], ['1 cup', 245]] },
  { slug: 'greek-yogurt', name: 'Greek yogurt (plain, non-fat)', p: 10.2, kcal: 59, c: 3.6, f: 0.4, source: 'USDA FDC', servings: [['1 katori', KATORI]] },
  { slug: 'milk-toned', name: 'Milk, toned', p: 3.1, kcal: 56, c: 4.6, f: 2.9, source: 'label', servings: [['1 glass', 258], ['100 ml', 103]] },
  { slug: 'milk-double-toned', name: 'Milk, double toned', p: 3.1, kcal: 45, c: 4.7, f: 1.5, source: 'label', servings: [['1 glass', 258], ['100 ml', 103]] },
  { slug: 'milk-full-cream', name: 'Milk, full cream', p: 3.2, kcal: 86, c: 4.8, f: 5.8, source: 'label', servings: [['1 glass', 258], ['100 ml', 103]] },
  { slug: 'cheese-slice', name: 'Cheese slice', p: 20, kcal: 310, c: 2, f: 25, source: 'label', approx: true, servings: [['1 slice', 20]] },

  // supplements
  { slug: 'whey', name: 'Whey protein', p: 80, kcal: 400, c: 10, f: 5, source: 'label', approx: true, servings: [['1 scoop', 30]] },
  { slug: 'protein-bar', name: 'Protein bar', p: 33, kcal: 380, c: 38, f: 13, source: 'label', approx: true, servings: [['1 piece', 60]] },

  // soy
  { slug: 'soya-chunks', name: 'Soya chunks (dry)', p: 52, kcal: 345, c: 33, f: 0.5, source: 'label', servings: [['1 handful', 25], ['1 katori', 50]] },
  { slug: 'soya-curry', name: 'Soya chunk curry', p: 10.4, kcal: 106, c: 7, f: 4, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'tofu', name: 'Tofu (firm)', p: 15.8, kcal: 144, c: 4.3, f: 8.7, source: 'USDA FDC', approx: true, servings: [['1 cup', 252], ['1 piece', 85]] },

  // meat & fish
  { slug: 'chicken-breast', name: 'Chicken breast (cooked)', p: 31, kcal: 165, c: 0, f: 3.6, source: 'USDA FDC', servings: [['1 piece', 120]] },
  { slug: 'chicken-breast-raw', name: 'Chicken breast (raw)', p: 22.5, kcal: 120, c: 0, f: 2.6, source: 'USDA FDC', servings: [['1 breast', 170]] },
  { slug: 'chicken-curry', name: 'Chicken curry', p: 12, kcal: 136, c: 4, f: 8, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'tandoori-chicken', name: 'Tandoori chicken', p: 25, kcal: 175, c: 3, f: 7, source: 'recipe', approx: true, servings: [['1 piece', 100]] },
  { slug: 'chicken-biryani', name: 'Chicken biryani', p: 8, kcal: 183, c: 22, f: 7, source: 'recipe', approx: true, servings: [['1 plate', 300], ['1 katori', KATORI]] },
  { slug: 'mutton-curry', name: 'Mutton curry', p: 11, kcal: 157, c: 3.5, f: 11, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'fish', name: 'Fish (white, grilled)', p: 26.2, kcal: 128, c: 0, f: 2.7, source: 'USDA FDC', servings: [['1 piece', 100]] },
  { slug: 'fish-curry', name: 'Fish curry', p: 12, kcal: 123, c: 3, f: 7, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'prawns', name: 'Prawns (cooked)', p: 24, kcal: 99, c: 0.2, f: 0.3, source: 'USDA FDC', servings: [['1 katori', 100]] },
  { slug: 'tuna', name: 'Tuna (canned in water)', p: 25.5, kcal: 116, c: 0, f: 0.8, source: 'USDA FDC', servings: [['1 can', 130]] },

  // dals & legumes (cooked dal: ~35 g raw dal + 3 g oil per 150 g katori)
  { slug: 'toor-dal', name: 'Toor dal (cooked)', p: 5.1, kcal: 93, c: 12.9, f: 2.3, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'moong-dal', name: 'Moong dal (cooked)', p: 5.7, kcal: 96, c: 13.1, f: 2.3, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'masoor-dal', name: 'Masoor dal (cooked)', p: 5.7, kcal: 98, c: 13.8, f: 2.2, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'chana', name: 'Chana (boiled chickpeas)', p: 8.9, kcal: 164, c: 27.4, f: 2.6, source: 'USDA FDC', servings: [['1 katori', KATORI], ['1 cup', 164]] },
  { slug: 'chole', name: 'Chole', p: 6.5, kcal: 148, c: 18, f: 5.5, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'rajma', name: 'Rajma (boiled)', p: 8.7, kcal: 127, c: 22.8, f: 0.5, source: 'USDA FDC', servings: [['1 katori', KATORI], ['1 cup', 177]] },
  { slug: 'rajma-curry', name: 'Rajma curry', p: 5.5, kcal: 114, c: 14, f: 4, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'sprouts-salad', name: 'Sprouts salad (moong)', p: 5.5, kcal: 80, c: 13, f: 0.6, source: 'recipe', approx: true, servings: [['1 katori', 120]] },
  { slug: 'moong-chilla', name: 'Moong dal chilla', p: 11.2, kcal: 176, c: 25.5, f: 3.3, source: 'recipe', approx: true, servings: [['1 piece', 70]] },
  { slug: 'khichdi', name: 'Khichdi', p: 4, kcal: 106, c: 17, f: 2.5, source: 'recipe', approx: true, servings: [['1 katori', KATORI], ['1 plate', 250]] },

  // nuts & seeds
  { slug: 'peanuts', name: 'Peanuts', p: 25.8, kcal: 567, c: 16.1, f: 49.2, source: 'USDA FDC', servings: [['1 handful', 30]] },
  { slug: 'peanut-butter', name: 'Peanut butter', p: 25.1, kcal: 588, c: 19.6, f: 50, source: 'USDA FDC', servings: [['1 tbsp', 16]] },
  { slug: 'almonds', name: 'Almonds', p: 21.2, kcal: 579, c: 21.6, f: 49.9, source: 'USDA FDC', servings: [['1 handful', 24], ['1 piece', 1.2]] },
  { slug: 'cashews', name: 'Cashews', p: 18.2, kcal: 553, c: 30.2, f: 43.9, source: 'USDA FDC', servings: [['1 handful', 28]] },
  { slug: 'walnuts', name: 'Walnuts', p: 15.2, kcal: 654, c: 13.7, f: 65.2, source: 'USDA FDC', servings: [['1 handful', 28]] },
  { slug: 'pumpkin-seeds', name: 'Pumpkin seeds', p: 30.2, kcal: 559, c: 10.7, f: 49.1, source: 'USDA FDC', servings: [['1 tbsp', 8]] },
  { slug: 'chia-seeds', name: 'Chia seeds', p: 16.5, kcal: 486, c: 42.1, f: 30.7, source: 'USDA FDC', servings: [['1 tbsp', 12]] },

  // grains & breakfast
  { slug: 'oats', name: 'Oats (dry)', p: 13.2, kcal: 379, c: 67.7, f: 6.5, source: 'USDA FDC', servings: [['1 katori', 40], ['1 cup', 81]] },
  { slug: 'roti', name: 'Roti', p: 9, kcal: 255, c: 52, f: 1.3, source: 'recipe', approx: true, servings: [['1 roti', 40]] },
  { slug: 'aloo-paratha', name: 'Aloo paratha', p: 5.5, kcal: 256, c: 36, f: 10, source: 'recipe', approx: true, servings: [['1 piece', 120]] },
  { slug: 'rice', name: 'Rice (cooked)', p: 2.7, kcal: 130, c: 28.2, f: 0.3, source: 'USDA FDC', servings: [['1 katori', KATORI], ['1 cup', 158]] },
  { slug: 'quinoa', name: 'Quinoa (cooked)', p: 4.4, kcal: 120, c: 21.3, f: 1.9, source: 'USDA FDC', servings: [['1 katori', KATORI], ['1 cup', 185]] },
  { slug: 'bread-wheat', name: 'Bread, whole wheat', p: 12.5, kcal: 252, c: 42.7, f: 3.5, source: 'USDA FDC', approx: true, servings: [['1 slice', 28]] },
  { slug: 'dosa', name: 'Dosa (plain)', p: 5, kcal: 187, c: 32.4, f: 4.1, source: 'recipe', approx: true, servings: [['1 dosa', 80]] },
  { slug: 'idli', name: 'Idli', p: 4.2, kcal: 115, c: 24.2, f: 0.4, source: 'recipe', approx: true, servings: [['1 idli', 45]] },
  { slug: 'sambar', name: 'Sambar', p: 2.5, kcal: 55, c: 7, f: 1.8, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'upma', name: 'Upma', p: 3.5, kcal: 140, c: 20, f: 5, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
  { slug: 'poha', name: 'Poha', p: 3, kcal: 153, c: 24, f: 5, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },

  // fruit & veg
  { slug: 'banana', name: 'Banana', p: 1.1, kcal: 89, c: 22.8, f: 0.3, source: 'USDA FDC', servings: [['1 piece', 118]] },
  { slug: 'mixed-veg', name: 'Mixed veg sabzi', p: 2.5, kcal: 87, c: 8, f: 5, source: 'recipe', approx: true, servings: [['1 katori', KATORI]] },
];

export const foodId = (slug: string) => `seed-food-${slug}`;
const servingId = (slug: string, n: number) => `seed-serving-${slug}-${n}`;

/** Foods the Fuel quick tiles log directly. */
export const SEED_FOOD = { egg: foodId('egg'), whey: foodId('whey') } as const;
/** …and the serving they log (each food's first serving is its default). */
export const SEED_SERVING = { egg: servingId('egg', 0), whey: servingId('whey', 0) } as const;

export const foodSeeds: (typeof foods.$inferInsert)[] = rows.map((r) => ({
  id: foodId(r.slug),
  name: r.name,
  proteinPer100g: r.p,
  kcalPer100g: r.kcal,
  carbsPer100g: r.c,
  fatPer100g: r.f,
  defaultServingId: servingId(r.slug, 0),
  source: r.source,
  isApprox: r.approx ?? false,
}));

export const foodServingSeeds: (typeof foodServings.$inferInsert)[] = rows.flatMap((r) =>
  [...r.servings, ['100 g', 100] as [string, number]].map(([label, grams], i) => ({
    id: servingId(r.slug, i),
    foodId: foodId(r.slug),
    label,
    grams,
  })),
);
