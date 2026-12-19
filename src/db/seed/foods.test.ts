import { parseServingLabel } from '@/domain/fuel';

import { foodServingSeeds, foodSeeds } from './foods';

/** Seed-data validation (spec §13): bad numbers here would silently skew every day's protein. */
describe('food seed data', () => {
  it('has about 60 foods with unique names and ids', () => {
    expect(foodSeeds.length).toBeGreaterThanOrEqual(55);
    const names = foodSeeds.map((f) => f.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    const ids = [...foodSeeds, ...foodServingSeeds].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('ids are fixed, readable slugs (never random)', () => {
    for (const f of foodSeeds) expect(f.id).toMatch(/^seed-food-[a-z0-9-]+$/);
    for (const s of foodServingSeeds) expect(s.id).toMatch(/^seed-serving-[a-z0-9-]+-\d+$/);
  });

  it('includes the spec’s must-haves', () => {
    const names = foodSeeds.map((f) => f.name.toLowerCase()).join('|');
    for (const must of [
      'egg',
      'egg white',
      'paneer',
      'curd',
      'milk, toned',
      'milk, full cream',
      'whey',
      'soya chunks',
      'chicken breast',
      'chicken curry',
      'fish',
      'moong dal',
      'toor dal',
      'masoor dal',
      'chana',
      'rajma',
      'chole',
      'tofu',
      'peanuts',
      'peanut butter',
      'almonds',
      'oats',
      'roti',
      'rice',
      'dosa',
      'idli',
      'sambar',
      'upma',
      'poha',
      'sprouts',
      'greek yogurt',
      'cheese slice',
      'mutton curry',
      'egg bhurji',
      'paneer bhurji',
    ])
      expect(names).toContain(must);
  });

  it.each(foodSeeds.map((f) => [f.name, f] as const))(
    '%s: source, protein, kcal plausible',
    (_, f) => {
      expect(['USDA FDC', 'NIN ICMR', 'label', 'recipe']).toContain(f.source);
      // home dishes vary by kitchen: they must say so
      if (f.source === 'recipe') expect(f.isApprox).toBe(true);
      expect(f.proteinPer100g).toBeGreaterThan(0);
      expect(f.proteinPer100g).toBeLessThanOrEqual(100);
      const { kcalPer100g: kcal, carbsPer100g: c, fatPer100g: fat } = f;
      expect(kcal).toBeGreaterThan(0);
      expect(kcal).toBeLessThanOrEqual(900);
      expect(f.proteinPer100g + (c ?? 0) + (fat ?? 0)).toBeLessThanOrEqual(100);
      if (kcal != null && c != null && fat != null) {
        // Atwater 4/4/9; fibre and rounding explain the rest
        const atwater = 4 * f.proteinPer100g + 4 * c + 9 * fat;
        expect(Math.abs(kcal - atwater)).toBeLessThanOrEqual(Math.max(20, kcal * 0.15));
      }
    },
  );

  it('every food has a default serving and a 100 g serving, all with positive grams', () => {
    for (const f of foodSeeds) {
      const own = foodServingSeeds.filter((s) => s.foodId === f.id);
      expect(own.length).toBeGreaterThanOrEqual(2);
      expect(own.map((s) => s.id)).toContain(f.defaultServingId);
      expect(own.map((s) => s.label)).toContain('100 g');
      for (const s of own) {
        expect(s.grams).toBeGreaterThan(0);
        expect(parseServingLabel(s.label).amount).toBeGreaterThan(0);
      }
    }
  });

  it('a whey scoop gives a realistic 20–30 g of protein; an egg about 6 g', () => {
    const per = (foodSlug: string, label: string) => {
      const f = foodSeeds.find((x) => x.id === `seed-food-${foodSlug}`)!;
      const s = foodServingSeeds.find((x) => x.foodId === f.id && x.label === label)!;
      return (f.proteinPer100g * s.grams) / 100;
    };
    expect(per('whey', '1 scoop')).toBeGreaterThanOrEqual(20);
    expect(per('whey', '1 scoop')).toBeLessThanOrEqual(30);
    expect(per('egg', '1 egg')).toBeCloseTo(6.3, 1);
  });
});
