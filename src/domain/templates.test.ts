import { exerciseSeeds, seedExerciseId } from '@/db/seed/exercises';

import { defaultTemplateFor, estimateMinutes, lowGroup, weeklySets } from './templates';
import { presetSplit, PRESETS } from './split';

const slugs = (name: string) => defaultTemplateFor(name).map((i) => i.slug);
const seedIds = new Set(exerciseSeeds.map((e) => e.id));

describe('defaultTemplateFor', () => {
  it('fills six exercises for a single-block day, compounds first', () => {
    expect(slugs('Push')).toHaveLength(6);
    expect(slugs('Push')[0]).toBe('barbell-bench-press');
    expect(slugs('Legs')[0]).toBe('back-squat');
  });

  it('splits the slots between the blocks a name mentions', () => {
    const s = slugs('Back & Biceps');
    expect(s.slice(0, 3)).toEqual(['deadlift', 'pull-up', 'barbell-row']);
    expect(s).toContain('barbell-curl');
    expect(s).toHaveLength(6);
  });

  it('never repeats an exercise when blocks overlap', () => {
    const s = slugs('Chest & Back');
    expect(new Set(s).size).toBe(s.length);
    const t = slugs('Arms biceps triceps');
    expect(new Set(t).size).toBe(t.length);
  });

  it('is case-insensitive and reads singulars', () => {
    expect(slugs('LEG DAY')).toEqual(slugs('Legs'));
    expect(slugs('shoulder')).toEqual(slugs('Shoulders'));
  });

  it('gives an unknown name nothing rather than a guess', () => {
    expect(defaultTemplateFor('Day 4')).toEqual([]);
    expect(defaultTemplateFor('Rest')).toEqual([]);
  });

  it('every preset day maps to real seed exercises', () => {
    for (const p of PRESETS) {
      for (const d of presetSplit(p.key).days.filter((x) => x.kind === 'workout')) {
        const items = defaultTemplateFor(d.name);
        expect(items.length).toBeGreaterThan(0);
        for (const i of items) expect(seedIds.has(seedExerciseId(i.slug))).toBe(true);
        for (const i of items)
          if (i.repMin !== null) expect(i.repMin).toBeLessThanOrEqual(i.repMax!);
      }
    }
  });
});

describe('estimateMinutes', () => {
  it('is ~45 s a set plus rest plus a 5 min warm-up, to the nearest 5', () => {
    // 3 × (45 + 90) = 405 s + 300 = 705 s ≈ 11.75 min → 10
    expect(estimateMinutes([{ sets: 3, restSec: 90 }])).toBe(10);
    expect(
      estimateMinutes(
        defaultTemplateFor('Push').map((i) => ({ sets: i.sets, restSec: i.restSec })),
      ),
    ).toBe(50);
  });
  it('is 0 for an empty day and uses the default rest when none is set', () => {
    expect(estimateMinutes([])).toBe(0);
    expect(estimateMinutes([{ sets: 3, restSec: null }])).toBe(10);
  });
});

describe('weeklySets / lowGroup', () => {
  const day = (items: [string, number][]) => ({
    items: items.map(([primaryMuscle, sets]) => ({ primaryMuscle, sets })),
  });
  it('sums primary-muscle sets into groups; cardio is ignored', () => {
    const w = weeklySets(
      [
        day([
          ['chest', 4],
          ['triceps', 3],
          ['quads', 4],
          ['cardio', 1],
        ]),
        day([['hamstrings', 3]]),
      ],
      null,
    );
    expect(w).toEqual({ chest: 4, back: 0, shoulders: 0, arms: 3, legs: 7, core: 0 });
  });
  it('scales a rotation to seven days', () => {
    expect(weeklySets([day([['back', 10]])], 4).back).toBe(18); // 10 × 7 / 4 = 17.5
  });
  it('flags the weakest big group when others train enough', () => {
    expect(lowGroup({ chest: 18, back: 14, shoulders: 12, arms: 12, legs: 9, core: 0 })).toBe(
      'legs',
    );
    expect(
      lowGroup({ chest: 18, back: 14, shoulders: 12, arms: 12, legs: 12, core: 0 }),
    ).toBeNull();
    expect(lowGroup({ chest: 0, back: 0, shoulders: 0, arms: 0, legs: 0, core: 0 })).toBeNull();
  });
});
