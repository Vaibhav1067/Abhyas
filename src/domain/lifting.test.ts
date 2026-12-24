import {
  e1rm,
  formatSet,
  nearestLoadable,
  overloadKg,
  plateLoad,
  prefillSets,
  previousFor,
  prFlags,
  restAfterTick,
  restoreSets,
  type SetLike,
  volume,
  warmupSets,
  workoutPrs,
  workoutSummary,
} from './lifting';

const set = (weightKg: number | null, reps: number | null, extra: Partial<SetLike> = {}) =>
  ({
    setType: 'normal',
    weightKg,
    perSide: false,
    addedOrAssistKg: null,
    reps,
    completed: true,
    ...extra,
  }) as SetLike;
const warm = (w: number, r: number) => set(w, r, { setType: 'warmup' });
const STD = [25, 20, 15, 10, 5, 2.5, 1.25].map((kg) => ({ kg, count: 4 }));

describe('e1rm (Epley)', () => {
  it('is w × (1 + reps/30)', () => {
    expect(e1rm(100, 10)).toBeCloseTo(133.33, 2);
    expect(e1rm(60, 1)).toBeCloseTo(62, 5);
  });
  it('is 0 for no reps or no weight', () => {
    expect(e1rm(100, 0)).toBe(0);
    expect(e1rm(0, 10)).toBe(0);
  });
});

describe('volume', () => {
  it('sums working sets only: warm-ups, unticked and empty sets are out', () => {
    const sets = [
      warm(40, 10),
      set(60, 10),
      set(60, 8),
      set(60, 8, { completed: false }),
      set(60, 0),
    ];
    expect(volume(sets, 'weight_reps')).toBe(1080);
  });
  it('counts both hands of a per-side dumbbell', () => {
    expect(volume([set(20, 10, { perSide: true })], 'weight_reps')).toBe(400);
  });
  it('drop and failure sets count; bodyweight counts added kg, never assisted', () => {
    expect(
      volume([set(50, 5, { setType: 'drop' }), set(40, 5, { setType: 'failure' })], 'weight_reps'),
    ).toBe(450);
    const bw = [
      set(null, 8, { addedOrAssistKg: 10 }),
      set(null, 8, { addedOrAssistKg: -20 }),
      set(null, 8),
    ];
    expect(volume(bw, 'bodyweight_reps')).toBe(80);
  });
  it('keeps decimals right (2.5 kg steps × odd reps)', () => {
    expect(volume([set(62.5, 7), set(1.25, 3)], 'weight_reps')).toBe(441.25);
  });
});

describe('prFlags', () => {
  const history = [set(100, 5), set(90, 8), warm(120, 1)];
  it('the first set ever is not a record (nothing to beat)', () => {
    expect(prFlags(set(100, 5), [], 'weight_reps')).toEqual({
      weight: false,
      e1rm: false,
      reps: false,
    });
  });
  it('ties are not records', () => {
    expect(prFlags(set(100, 5), history, 'weight_reps')).toEqual({
      weight: false,
      e1rm: false,
      reps: false,
    });
  });
  it('heavier weight is a weight record (warm-ups in history do not count)', () => {
    // 120 × 1 was a warm-up, so 105 is the heaviest working set
    expect(prFlags(set(105, 1), history, 'weight_reps').weight).toBe(true);
  });
  it('more reps at a weight done before is a reps record, and here an e1RM one too', () => {
    expect(prFlags(set(90, 9), history, 'weight_reps')).toEqual({
      weight: false,
      e1rm: true,
      reps: true,
    });
  });
  it('more reps at a new weight is not a reps record', () => {
    expect(prFlags(set(95, 3), history, 'weight_reps').reps).toBe(false);
  });
  it('warm-ups and unticked sets never set records', () => {
    expect(prFlags(warm(200, 5), history, 'weight_reps')).toEqual({
      weight: false,
      e1rm: false,
      reps: false,
    });
    expect(prFlags(set(200, 5, { completed: false }), history, 'weight_reps').weight).toBe(false);
  });
  it('compares per-side dumbbells by both hands', () => {
    const h = [set(40, 8)];
    expect(prFlags(set(22, 8, { perSide: true }), h, 'weight_reps').weight).toBe(true);
    expect(prFlags(set(20, 8, { perSide: true }), h, 'weight_reps').weight).toBe(false);
  });
  it('bodyweight: added kg and reps records, no e1RM; timed work has none', () => {
    const h = [set(null, 10), set(null, 6, { addedOrAssistKg: 10 })];
    expect(prFlags(set(null, 12), h, 'bodyweight_reps')).toEqual({
      weight: false,
      e1rm: false,
      reps: true,
    });
    expect(prFlags(set(null, 5, { addedOrAssistKg: 15 }), h, 'bodyweight_reps').weight).toBe(true);
    expect(
      prFlags(
        set(null, null, { durationSec: 90 }),
        [set(null, null, { durationSec: 60 })],
        'duration',
      ).weight,
    ).toBe(false);
  });
});

describe('workoutPrs', () => {
  it('judges each set against history plus the sets before it', () => {
    const sets = [
      { ...set(102.5, 5), id: 'a' },
      { ...set(102.5, 5), id: 'b' },
      { ...set(105, 3), id: 'c' },
    ];
    const flags = workoutPrs(sets, [set(100, 5)], 'weight_reps');
    expect(flags.get('a')?.weight).toBe(true);
    expect(flags.get('b')?.weight).toBe(false); // ties the set before it
    expect(flags.get('c')?.weight).toBe(true);
  });
  it('a first-ever session sets no records, even as its sets climb', () => {
    const sets = [
      { ...set(60, 5), id: 'a' },
      { ...set(70, 5), id: 'b' },
    ];
    expect(workoutPrs(sets, [], 'weight_reps').get('b')?.weight).toBe(false);
    // history of warm-ups only is still nothing to beat
    expect(workoutPrs(sets, [warm(40, 10)], 'weight_reps').get('b')?.weight).toBe(false);
  });
});

describe('overloadKg', () => {
  const prefs = { upperKg: 2.5, lowerKg: 5 };
  const o = { lower: false, prefs, perSide: false, step: 2.5 };
  it('adds the upper / lower increment when every working set hit the top of the range', () => {
    const last = [warm(40, 5), set(60, 12), set(60, 12)];
    expect(overloadKg(last, 12, o)).toBe(2.5);
    expect(overloadKg(last, 12, { ...o, lower: true })).toBe(5);
  });
  it('waits if any working set fell short, or there is no range or history', () => {
    expect(overloadKg([set(60, 12), set(60, 11)], 12, o)).toBeNull();
    expect(overloadKg([set(60, 12)], null, o)).toBeNull();
    expect(overloadKg([], 12, o)).toBeNull();
  });
  it('per-side dumbbells go up one step per hand', () => {
    expect(overloadKg([set(20, 12, { perSide: true })], 12, { ...o, perSide: true, step: 2 })).toBe(
      2,
    );
  });
  it('uses the configured increments', () => {
    expect(overloadKg([set(60, 10)], 10, { ...o, prefs: { upperKg: 1.25, lowerKg: 2.5 } })).toBe(
      1.25,
    );
  });
});

describe('prefillSets / previousFor', () => {
  it('copies last time set by set and repeats the last one', () => {
    const p = prefillSets([set(60, 10), set(60, 9)], 3, {
      repMin: 8,
      repMax: 12,
      addKg: null,
      perSide: false,
    });
    expect(p.map((s) => [s.weightKg, s.reps])).toEqual([
      [60, 10],
      [60, 9],
      [60, 9],
    ]);
  });
  it('adds the overload and restarts reps at the bottom of the range', () => {
    const p = prefillSets([set(60, 12)], 2, { repMin: 8, repMax: 12, addKg: 2.5, perSide: false });
    expect(p.map((s) => [s.weightKg, s.reps])).toEqual([
      [62.5, 8],
      [62.5, 8],
    ]);
  });
  it('with no history: no weight, reps from the range', () => {
    const p = prefillSets([], 2, { repMin: 8, repMax: 12, addKg: null, perSide: true });
    expect(p).toEqual([
      { weightKg: null, reps: 12, perSide: true, addedOrAssistKg: null, durationSec: null },
      { weightKg: null, reps: 12, perSide: true, addedOrAssistKg: null, durationSec: null },
    ]);
  });
  it('matches warm-ups to warm-ups and working sets to working sets', () => {
    const last = [warm(20, 10), warm(40, 5), set(60, 10), set(60, 8)];
    expect(previousFor(last, 'normal', 1)?.reps).toBe(8);
    expect(previousFor(last, 'warmup', 1)?.weightKg).toBe(40);
    expect(previousFor(last, 'normal', 5)).toBeNull();
  });
});

describe('plateLoad', () => {
  it('loads 100 kg with two plates per side, 102.5 with three', () => {
    expect(plateLoad(100, STD)).toEqual({ ok: true, perSide: [20, 20] });
    expect(plateLoad(102.5, STD)).toEqual({ ok: true, perSide: [20, 20, 1.25] });
  });
  it('the bar alone needs no plates; 21.25 is impossible', () => {
    expect(plateLoad(20, STD)).toEqual({ ok: true, perSide: [] });
    expect(plateLoad(21.25, STD)).toEqual({ ok: false, below: 20, above: 22.5 });
  });
  it('below the bar can only go up to the bar', () => {
    expect(plateLoad(10, STD)).toEqual({ ok: false, below: null, above: 20 });
  });
  it('respects how many plates the gym has (pairs only)', () => {
    // one pair of 20s, three 10s (= one pair): 20 + 10 per side max
    const few = [
      { kg: 20, count: 2 },
      { kg: 10, count: 3 },
    ];
    expect(plateLoad(80, few)).toEqual({ ok: true, perSide: [20, 10] });
    expect(plateLoad(100, few)).toEqual({ ok: false, below: 80, above: null });
  });
  it('finds a solution greedy would miss', () => {
    // 30 per side from 25×1 pair and 15×2 pairs: greedy takes 25 and gets stuck
    const p = [
      { kg: 25, count: 2 },
      { kg: 15, count: 4 },
    ];
    expect(plateLoad(80, p)).toEqual({ ok: true, perSide: [15, 15] });
  });
  it('nearestLoadable rounds to the closest loadable total, ties down', () => {
    expect(nearestLoadable(41.2, STD)).toBe(40);
    expect(nearestLoadable(41.25, STD)).toBe(40);
    expect(nearestLoadable(42.4, STD)).toBe(42.5);
    expect(nearestLoadable(5, STD)).toBe(20);
  });
});

describe('warmupSets', () => {
  it('ramps bar × 10, 40 % × 8, 60 % × 5, 80 % × 2 on loadable weights', () => {
    expect(warmupSets(100, { barbell: true, plates: STD, step: 2.5 })).toEqual([
      { weightKg: 20, reps: 10 },
      { weightKg: 40, reps: 8 },
      { weightKg: 60, reps: 5 },
      { weightKg: 80, reps: 2 },
    ]);
  });
  it('rounds odd percentages to plates and drops repeats', () => {
    // 40 % of 47.5 = 19 → bar (repeat), 60 % = 28.5 → 27.5, 80 % = 38 → 37.5
    expect(warmupSets(47.5, { barbell: true, plates: STD, step: 2.5 })).toEqual([
      { weightKg: 20, reps: 10 },
      { weightKg: 27.5, reps: 5 },
      { weightKg: 37.5, reps: 2 },
    ]);
  });
  it('a working set at the bar needs no warm-up; dumbbells round to the step', () => {
    expect(warmupSets(20, { barbell: true, plates: STD, step: 2.5 })).toEqual([]);
    expect(warmupSets(30, { barbell: false, plates: [], step: 2 })).toEqual([
      { weightKg: 12, reps: 8 },
      { weightKg: 18, reps: 5 },
      { weightKg: 24, reps: 2 },
    ]);
  });
});

describe('restoreSets', () => {
  const kgs = (sessions: SetLike[][], target: number) =>
    restoreSets(sessions, target).map((s) => s.weightKg);
  it('puts back sets a shorter session left out', () => {
    expect(
      kgs(
        [
          [set(60, 8), set(70, 8)],
          [set(60, 8), set(70, 8), set(80, 8)],
        ],
        3,
      ),
    ).toEqual([60, 70, 80]);
  });
  it('ignores an older session with other weights', () => {
    expect(
      kgs(
        [
          [set(65, 8), set(75, 8)],
          [set(60, 8), set(70, 8), set(80, 8)],
        ],
        3,
      ),
    ).toEqual([65, 75]);
  });
  it('leaves a full session and no history alone', () => {
    expect(kgs([[set(60, 8)], [set(60, 8), set(70, 8)]], 1)).toEqual([60]);
    expect(kgs([], 3)).toEqual([]);
  });
});

describe('restAfterTick (supersets)', () => {
  const group = [
    { id: 'a', rounds: [true, false, false] },
    { id: 'b', rounds: [false, false, false] },
  ];
  it('no rest after A while B still has the round to do', () => {
    expect(restAfterTick(group, 'a', 0)).toBe(false);
  });
  it('rest after the last exercise of the round', () => {
    expect(restAfterTick(group, 'b', 0)).toBe(true);
  });
  it('rest if B has fewer sets than A', () => {
    expect(
      restAfterTick(
        [
          { id: 'a', rounds: [true, true] },
          { id: 'b', rounds: [true] },
        ],
        'a',
        1,
      ),
    ).toBe(true);
  });
  it('a plain exercise always rests', () => {
    expect(restAfterTick([{ id: 'a', rounds: [true] }], 'a', 0)).toBe(true);
  });
});

describe('workoutSummary', () => {
  const pr = { isPrWeight: false, isPrE1rm: false, isPrReps: false };
  it('adds up minutes, working sets, volume, PRs per exercise and muscles hit', () => {
    const s = workoutSummary(
      [
        {
          type: 'weight_reps',
          primaryMuscle: 'chest',
          sets: [
            { ...warm(40, 10), ...pr },
            { ...set(80, 5), ...pr, isPrWeight: true },
            { ...set(80, 5), ...pr, isPrE1rm: true },
          ],
        },
        { type: 'weight_reps', primaryMuscle: 'triceps', sets: [{ ...set(30, 10), ...pr }] },
        {
          type: 'weight_reps',
          primaryMuscle: 'back',
          sets: [{ ...set(50, 10, { completed: false }), ...pr }],
        },
      ],
      0,
      61.5 * 60000,
    );
    expect(s).toEqual({
      minutes: 62,
      sets: 3,
      volumeKg: 1100,
      prs: 1,
      muscles: ['chest', 'triceps'],
    });
  });
});

describe('formatSet', () => {
  it('reads like the PREVIOUS column', () => {
    expect(formatSet(set(62.5, 8), 'weight_reps')).toBe('62.5 × 8');
    expect(formatSet(set(null, 8, { addedOrAssistKg: 10 }), 'bodyweight_reps')).toBe('+10 × 8');
    expect(formatSet(set(null, 6, { addedOrAssistKg: -20 }), 'bodyweight_reps')).toBe('−20 × 6');
    expect(formatSet(set(null, 12), 'bodyweight_reps')).toBe('BW × 12');
    expect(formatSet(set(null, null, { durationSec: 45 }), 'duration')).toBe('45 s');
  });
});
