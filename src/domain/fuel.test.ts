import {
  averageLogged,
  bySlot,
  describeAmount,
  foodFormSchema,
  foodFromForm,
  lastDays,
  matchFoodQuery,
  nutrientsFor,
  type ParseableFood,
  parseFoodQuery,
  parseServingLabel,
  proteinHistory,
  proteinLeft,
  proteinMet,
  searchFoods,
  servingLabelFrom,
  singular,
  slotForHour,
  sumNutrients,
  topSources,
  unitOf,
} from './fuel';

const food = (id: string, name: string, servings: [string, number][]): ParseableFood => ({
  id,
  name,
  defaultServingId: `${id}-0`,
  servings: [...servings, ['100 g', 100] as [string, number]].map(([label, grams], i) => ({
    id: `${id}-${i}`,
    label,
    grams,
  })),
});

const FOODS = [
  food('egg', 'Egg', [['1 egg', 50]]),
  food('white', 'Egg white', [['1 egg white', 33]]),
  food('bhurji', 'Egg bhurji', [['1 katori', 120]]),
  food('paneer', 'Paneer', [['1 piece', 25]]),
  food('pbhurji', 'Paneer bhurji', [['1 katori', 150]]),
  food('whey', 'Whey protein', [['1 scoop', 30]]),
  food('milk', 'Milk, toned', [
    ['1 glass', 258],
    ['100 ml', 103],
  ]),
  food('milkfull', 'Milk, full cream', [
    ['1 glass', 258],
    ['100 ml', 103],
  ]),
  food('roti', 'Roti', [['1 roti', 40]]),
  food('toor', 'Toor dal', [['1 katori', 150]]),
  food('moong', 'Moong dal', [['1 katori', 150]]),
];

describe('slotForHour', () => {
  it.each([
    [4, 'breakfast'],
    [10, 'breakfast'],
    [11, 'lunch'],
    [15, 'lunch'],
    [16, 'snacks'],
    [18, 'snacks'],
    [19, 'dinner'],
    [23, 'dinner'],
    [0, 'dinner'],
    [3, 'dinner'],
  ])('%i h → %s', (h, slot) => expect(slotForHour(h)).toBe(slot));
});

describe('nutrientsFor', () => {
  const paneer = { proteinPer100g: 18.3, kcalPer100g: 265, carbsPer100g: 1.2, fatPer100g: 20.8 };
  it('scales per-100 g values and rounds', () => {
    expect(nutrientsFor(paneer, 200)).toEqual({
      proteinG: 36.6,
      kcal: 530,
      carbsG: 2.4,
      fatG: 41.6,
    });
    expect(nutrientsFor(paneer, 25).proteinG).toBe(4.6);
  });
  it('keeps unknown macros null and never goes negative', () => {
    const custom = { proteinPer100g: 10, kcalPer100g: null, carbsPer100g: null, fatPer100g: 0 };
    expect(nutrientsFor(custom, 55)).toEqual({ proteinG: 5.5, kcal: null, carbsG: null, fatG: 0 });
    expect(nutrientsFor(custom, -10).proteinG).toBe(0);
  });
  it('avoids float noise (0.1 + 0.2)', () => {
    expect(nutrientsFor({ ...paneer, proteinPer100g: 3.1 }, 300).proteinG).toBe(9.3);
  });
});

describe('units and serving labels', () => {
  it('maps typed unit words to canonical units', () => {
    expect(unitOf('GMS')).toBe('g');
    expect(unitOf('bowl')).toBe('katori');
    expect(unitOf('scoops')).toBe('scoop');
    expect(unitOf('eggs')).toBeNull();
  });
  it('reads a serving label', () => {
    expect(parseServingLabel('100 ml')).toEqual({ amount: 100, unit: 'ml', rest: 'ml' });
    expect(parseServingLabel('1 egg white')).toEqual({ amount: 1, unit: 'egg', rest: 'egg white' });
    expect(parseServingLabel('bowl')).toEqual({ amount: 1, unit: '', rest: 'bowl' });
  });
  it('describes amounts in the serving’s own words', () => {
    expect(describeAmount(2, '1 egg', 100)).toBe('2 eggs');
    expect(describeAmount(1, '1 egg', 50)).toBe('1 egg');
    expect(describeAmount(1.5, '100 g', 150)).toBe('150 g');
    expect(describeAmount(1.5, '1 scoop', 45)).toBe('1.5 scoops');
    expect(describeAmount(2, '1 glass', 516)).toBe('2 glasses');
    expect(describeAmount(2, '1 tbsp', 16)).toBe('2 tbsp');
    expect(describeAmount(1, null, 42)).toBe('42 g');
    expect(describeAmount(1, null, null)).toBe('');
  });
  it('turns a typed serving name into a label', () => {
    expect(servingLabelFrom(' bowl ')).toBe('1 bowl');
    expect(servingLabelFrom('2 slices')).toBe('2 slices');
  });
});

describe('singular', () => {
  it.each([
    ['eggs', 'egg'],
    ['rotis', 'roti'],
    ['idlis', 'idli'],
    ['slices', 'slice'],
    ['potatoes', 'potato'],
    ['berries', 'berry'],
    ['hummus', 'hummus'],
    ['glass', 'glass'],
    ['oats', 'oat'],
    ['dal', 'dal'],
  ])('%s → %s', (w, s) => expect(singular(w)).toBe(s));
});

describe('parseFoodQuery', () => {
  it.each([
    ['2 eggs', { quantity: 2, unit: null, query: 'eggs' }],
    ['150 g paneer', { quantity: 150, unit: 'g', query: 'paneer' }],
    ['150g paneer', { quantity: 150, unit: 'g', query: 'paneer' }],
    ['1.5 scoop whey', { quantity: 1.5, unit: 'scoop', query: 'whey' }],
    ['200ml milk', { quantity: 200, unit: 'ml', query: 'milk' }],
    ['  2 X Roti ', { quantity: 2, unit: null, query: 'roti' }],
    ['2x roti', { quantity: 2, unit: null, query: 'roti' }],
    ['1/2 katori of dal', { quantity: 0.5, unit: 'katori', query: 'dal' }],
    ['.5 scoop whey', { quantity: 0.5, unit: 'scoop', query: 'whey' }],
    ['1,5 scoop whey', { quantity: 1.5, unit: 'scoop', query: 'whey' }],
    ['1,000 ml milk', { quantity: 1000, unit: 'ml', query: 'milk' }],
    ['paneer 150 g', { quantity: 150, unit: 'g', query: 'paneer' }],
    ['egg 3', { quantity: 3, unit: null, query: 'egg' }],
    ['paneer', { quantity: null, unit: null, query: 'paneer' }],
    ['2 egg whites', { quantity: 2, unit: null, query: 'egg whites' }],
    ['2 xyz', { quantity: 2, unit: null, query: 'xyz' }],
  ])('%s', (text, expected) => expect(parseFoodQuery(text)).toEqual(expected));

  it.each(['', '   ', '150 g', '0 eggs', '1/0 roti', '2', '!!', '-2 eggs', '+1 roti'])(
    'rejects %j',
    (text) => expect(parseFoodQuery(text)).toBeNull(),
  );
});

describe('searchFoods', () => {
  const names = (q: string) => searchFoods(FOODS, q).map((f) => f.name);
  it('puts the exact name first, then names starting with the word', () => {
    expect(names('egg')).toEqual(['Egg', 'Egg white', 'Egg bhurji']);
    expect(names('paneer')).toEqual(['Paneer', 'Paneer bhurji']);
  });
  it('matches word prefixes and forgives plurals', () => {
    expect(names('pan')[0]).toBe('Paneer');
    expect(names('eggs')[0]).toBe('Egg');
    expect(names('bhurji')).toEqual(['Egg bhurji', 'Paneer bhurji']);
  });
  it('prefers fewer extra words (milk → toned before full cream)', () => {
    expect(names('milk')).toEqual(['Milk, toned', 'Milk, full cream']);
  });
  it('needs every word, ignores case and punctuation', () => {
    expect(names('MILK full')).toEqual(['Milk, full cream']);
    expect(names('pizza')).toEqual([]);
    expect(names('  ')).toEqual([]);
  });
});

describe('matchFoodQuery', () => {
  const m = (text: string) => {
    const r = matchFoodQuery(FOODS, text);
    return (
      r && { food: r.food.name, serving: r.serving.label, quantity: r.quantity, grams: r.grams }
    );
  };
  it('counts default servings without a unit', () => {
    expect(m('2 eggs')).toEqual({ food: 'Egg', serving: '1 egg', quantity: 2, grams: 100 });
    expect(m('3 rotis')).toEqual({ food: 'Roti', serving: '1 roti', quantity: 3, grams: 120 });
    expect(m('paneer')).toEqual({ food: 'Paneer', serving: '1 piece', quantity: 1, grams: 25 });
  });
  it('uses the serving in the typed unit', () => {
    expect(m('150 g paneer')).toEqual({
      food: 'Paneer',
      serving: '100 g',
      quantity: 1.5,
      grams: 150,
    });
    expect(m('1.5 scoop whey')).toEqual({
      food: 'Whey protein',
      serving: '1 scoop',
      quantity: 1.5,
      grams: 45,
    });
    expect(m('200ml milk')).toEqual({
      food: 'Milk, toned',
      serving: '100 ml',
      quantity: 2,
      grams: 206,
    });
    expect(m('1 bowl toor dal')).toEqual({
      food: 'Toor dal',
      serving: '1 katori',
      quantity: 1,
      grams: 150,
    });
  });
  it('never swaps in another food for a unit, and falls back to grams for ml', () => {
    // Egg has no katori: null, not Egg bhurji
    expect(m('1 katori egg')).toBeNull();
    // a piece of a count-noun default ("1 egg") is that serving
    expect(m('2 pcs egg')).toEqual({ food: 'Egg', serving: '1 egg', quantity: 2, grams: 100 });
    expect(m('300 ml dal')).toEqual({
      food: 'Toor dal',
      serving: '100 g',
      quantity: 3,
      grams: 300,
    });
  });
  it('reads a large bare number as grams and rejects absurd amounts', () => {
    expect(m('150 paneer')).toEqual({
      food: 'Paneer',
      serving: '100 g',
      quantity: 1.5,
      grams: 150,
    });
    expect(m('99999 eggs')).toBeNull();
    expect(m('21 scoop whey')).toBeNull();
    expect(m('5000 g paneer')).toBeNull();
    expect(m('0 eggs')).toBeNull();
    expect(m('-2 eggs')).toBeNull();
    expect(m('19 eggs')?.quantity).toBe(19);
  });
  it('returns null for unknown foods or units nobody has, never throws', () => {
    expect(m('2 pizzas')).toBeNull();
    expect(m('1 scoop paneer')).toBeNull();
    expect(m('')).toBeNull();
    expect(m('🍕🍕')).toBeNull();
    expect(matchFoodQuery([], '2 eggs')).toBeNull();
  });
});

describe('totals', () => {
  const e = (slot: 'breakfast' | 'dinner', p: number, kcal: number | null) => ({
    mealSlot: slot,
    proteinG: p,
    kcal,
    carbsG: null,
    fatG: 1.1,
  });
  it('sums nutrients, treating unknown macros as 0', () => {
    expect(sumNutrients([e('breakfast', 12.6, 155), e('dinner', 0.2, null)])).toEqual({
      proteinG: 12.8,
      kcal: 155,
      carbsG: 0,
      fatG: 2.2,
    });
    expect(sumNutrients([])).toEqual({ proteinG: 0, kcal: 0, carbsG: 0, fatG: 0 });
  });
  it('groups by slot with every slot present, in order', () => {
    const g = bySlot([e('dinner', 1, 1), e('breakfast', 2, 2), e('dinner', 3, 3)]);
    expect(Object.keys(g)).toEqual(['breakfast', 'lunch', 'snacks', 'dinner', 'post_workout']);
    expect(g.dinner.map((x) => x.proteinG)).toEqual([1, 3]);
    expect(g.lunch).toEqual([]);
  });
});

describe('history', () => {
  it('lists the last n days across a month and leap day', () => {
    expect(lastDays('2028-03-01', 3)).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
  });
  it('compares each day with its own goal, not today’s', () => {
    const goals: Record<string, number> = { '2026-12-17': 100, '2026-12-18': 150 };
    const h = proteinHistory(
      ['2026-12-17', '2026-12-18', '2026-12-19'],
      [
        { day: '2026-12-17', proteinG: 120 },
        { day: '2026-12-18', proteinG: 120 },
      ],
      (d) => goals[d] ?? 150,
    );
    expect(h.map((x) => [x.day, x.proteinG, x.goalG, x.hit])).toEqual([
      ['2026-12-17', 120, 100, true],
      ['2026-12-18', 120, 150, false],
      ['2026-12-19', 0, 150, false],
    ]);
  });
  it('hits exactly at the goal; a 0 goal never counts', () => {
    const h = proteinHistory(
      ['a', 'b'],
      [
        { day: 'a', proteinG: 120 },
        { day: 'b', proteinG: 5 },
      ],
      (d) => (d === 'a' ? 120 : 0),
    );
    expect(h.map((x) => x.hit)).toEqual([true, false]);
  });
  it('counts a day that rounds to its own goal', () => {
    const goals: Record<string, number> = { a: 120, b: 121, c: 120 };
    const h = proteinHistory(
      ['a', 'b', 'c'],
      [
        { day: 'a', proteinG: 119.6 },
        { day: 'b', proteinG: 119.6 },
        { day: 'c', proteinG: 119.4 },
      ],
      (d) => goals[d],
    );
    expect(h.map((x) => x.hit)).toEqual([true, false, false]);
  });
  it('left and met agree with the rounded number on screen', () => {
    expect([119.6, 119.4, 140].map((g) => proteinLeft(g, 120))).toEqual([0, 1, 0]);
    expect([119.6, 119.5 - 1e-13, 119.4].map((g) => proteinMet(g, 120))).toEqual([
      true,
      true,
      false,
    ]);
    // a week's average goal
    expect(proteinMet(120.4, 120.4)).toBe(true);
    expect(proteinMet(5, 0)).toBe(false);
  });
  it('averages logged days only', () => {
    const h = proteinHistory(
      ['a', 'b', 'c'],
      [
        { day: 'a', proteinG: 100 },
        { day: 'c', proteinG: 131 },
      ],
      () => 120,
    );
    expect(averageLogged(h)).toBe(116);
    expect(averageLogged(proteinHistory(['a'], [], () => 120))).toBeNull();
  });
  it('ranks top sources and pools quick adds', () => {
    expect(
      topSources(
        [
          { foodId: 'egg', name: 'Egg', proteinG: 12.6 },
          { foodId: null, name: null, proteinG: 10 },
          { foodId: 'whey', name: 'Whey', proteinG: 24 },
          { foodId: 'egg', name: 'Egg', proteinG: 12.6 },
          { foodId: null, name: null, proteinG: 20 },
          { foodId: 'banana', name: 'Banana', proteinG: 0 },
        ],
        3,
      ),
    ).toEqual([
      { foodId: null, name: null, proteinG: 30 },
      { foodId: 'egg', name: 'Egg', proteinG: 25.2 },
      { foodId: 'whey', name: 'Whey', proteinG: 24 },
    ]);
  });
});

describe('custom food form', () => {
  const base = {
    name: ' Sattu shake ',
    protein: '20',
    kcal: '',
    carbs: '',
    fat: '',
    servingLabel: '',
    servingGrams: '',
  };
  it('parses a minimal food', () => {
    const r = foodFormSchema.safeParse(base);
    expect(r.success && foodFromForm(r.data)).toEqual({
      name: 'Sattu shake',
      proteinPer100g: 20,
      kcalPer100g: null,
      carbsPer100g: null,
      fatPer100g: null,
      serving: null,
    });
  });
  it('keeps macros and a serving', () => {
    const r = foodFormSchema.safeParse({
      ...base,
      kcal: '350',
      fat: '6.5',
      servingLabel: '1 glass',
      servingGrams: '250',
    });
    expect(r.success && foodFromForm(r.data)).toMatchObject({
      kcalPer100g: 350,
      fatPer100g: 6.5,
      carbsPer100g: null,
      serving: { label: '1 glass', grams: 250 },
    });
  });
  it.each([
    { name: '' },
    { protein: '0' },
    { protein: '101' },
    { protein: 'abc' },
    { kcal: '1000' },
    { servingLabel: 'bowl' },
    { servingGrams: '200' },
    { servingLabel: 'bowl', servingGrams: '0' },
    { servingLabel: '0 bowl', servingGrams: '200' },
    { servingLabel: '100 g', servingGrams: '100' },
    { servingLabel: '100g', servingGrams: '100' },
  ])('rejects %j', (patch) =>
    expect(foodFormSchema.safeParse({ ...base, ...patch }).success).toBe(false),
  );
});
