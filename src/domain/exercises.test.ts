import { exerciseSeeds } from '@/db/seed/exercises';

import {
  defaultPerSide,
  EQUIPMENT,
  exerciseProblem,
  EXERCISE_TYPES,
  filterExercises,
  isLowerBody,
  MUSCLES,
  weightStep,
} from './exercises';

/** Seed-data validation (spec §13). */
describe('exercise seed data', () => {
  it('has about 80 exercises with unique names and fixed slug ids', () => {
    expect(exerciseSeeds.length).toBeGreaterThanOrEqual(75);
    const names = exerciseSeeds.map((e) => e.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    const ids = exerciseSeeds.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^seed-ex-[a-z0-9-]+$/);
  });

  it('uses only known muscles, equipment and types, never itself as a secondary', () => {
    for (const e of exerciseSeeds) {
      expect(MUSCLES).toContain(e.primaryMuscle);
      for (const m of e.secondaryMuscles ?? []) expect(MUSCLES).toContain(m);
      expect(e.secondaryMuscles).not.toContain(e.primaryMuscle);
      expect(EQUIPMENT).toContain(e.equipment);
      expect(EXERCISE_TYPES).toContain(e.type);
      expect(e.isCustom).toBe(false);
    }
  });

  it('covers every muscle and every equipment kind', () => {
    for (const m of MUSCLES) expect(exerciseSeeds.some((e) => e.primaryMuscle === m)).toBe(true);
    for (const q of EQUIPMENT) expect(exerciseSeeds.some((e) => e.equipment === q)).toBe(true);
  });
});

const lib = [
  {
    id: '1',
    name: 'Barbell row',
    primaryMuscle: 'back',
    secondaryMuscles: ['biceps'],
    equipment: 'barbell',
    type: 'weight_reps',
  },
  {
    id: '2',
    name: 'One-arm dumbbell row',
    primaryMuscle: 'back',
    secondaryMuscles: [],
    equipment: 'dumbbell',
    type: 'weight_reps',
  },
  {
    id: '3',
    name: 'Barbell curl',
    primaryMuscle: 'biceps',
    secondaryMuscles: [],
    equipment: 'barbell',
    type: 'weight_reps',
  },
  {
    id: '4',
    name: 'Rowing machine',
    primaryMuscle: 'cardio',
    secondaryMuscles: [],
    equipment: 'machine',
    type: 'distance_duration',
  },
];
const names = (r: typeof lib) => r.map((e) => e.name);

describe('filterExercises', () => {
  it('matches word starts in any order, names starting with the query first', () => {
    expect(names(filterExercises(lib, 'row', null, null))).toEqual([
      'Rowing machine',
      'Barbell row',
      'One-arm dumbbell row',
    ]);
    expect(names(filterExercises(lib, 'dumbbell row', null, null))).toEqual([
      'One-arm dumbbell row',
    ]);
    expect(names(filterExercises(lib, 'arm', null, null))).toEqual(['One-arm dumbbell row']);
    expect(filterExercises(lib, 'ow', null, null)).toEqual([]);
  });
  it('filters by primary or secondary muscle, and by equipment', () => {
    expect(names(filterExercises(lib, '', 'biceps', null))).toEqual([
      'Barbell row',
      'Barbell curl',
    ]);
    expect(names(filterExercises(lib, '', null, 'barbell'))).toEqual([
      'Barbell row',
      'Barbell curl',
    ]);
    expect(names(filterExercises(lib, 'bar', 'back', 'barbell'))).toEqual(['Barbell row']);
  });
});

describe('weight steps and sides', () => {
  it('2 kg for dumbbells and kettlebells, 2.5 kg otherwise, the exercise’s own step first', () => {
    expect(weightStep({ equipment: 'dumbbell' })).toBe(2);
    expect(weightStep({ equipment: 'kettlebell' })).toBe(2);
    expect(weightStep({ equipment: 'barbell' })).toBe(2.5);
    expect(weightStep({ equipment: 'dumbbell', weightStep: 1 })).toBe(1);
    expect(weightStep({ equipment: 'machine', weightStep: 0 })).toBe(2.5);
  });
  it('dumbbells are per side; legs are lower body', () => {
    expect(defaultPerSide('dumbbell')).toBe(true);
    expect(defaultPerSide('barbell')).toBe(false);
    expect(isLowerBody('quads')).toBe(true);
    expect(isLowerBody('chest')).toBe(false);
  });
});

describe('exerciseProblem', () => {
  const input = {
    name: 'Zercher squat',
    primaryMuscle: 'quads',
    secondaryMuscles: [],
    equipment: 'barbell',
    type: 'weight_reps',
    weightStep: null,
    notes: null,
  } as const;
  it('needs a name that is new (ignoring case and spaces)', () => {
    expect(exerciseProblem({ ...input, secondaryMuscles: [] }, ['Back squat'])).toBeNull();
    expect(exerciseProblem({ ...input, secondaryMuscles: [], name: '  ' }, [])).toBe('name');
    expect(exerciseProblem({ ...input, secondaryMuscles: [], name: 'x'.repeat(51) }, [])).toBe(
      'name',
    );
    expect(
      exerciseProblem({ ...input, secondaryMuscles: [], name: ' zercher SQUAT ' }, [
        'Zercher squat',
      ]),
    ).toBe('duplicate');
  });
});
