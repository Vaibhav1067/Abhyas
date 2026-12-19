import { parseQuickLog, quickSets } from './quicklog';

describe('parseQuickLog', () => {
  it.each([
    ['4 × 10 @ 50 kg', { sets: 4, reps: 10, weightKg: 50, addedKg: null }],
    ['4x10@50', { sets: 4, reps: 10, weightKg: 50, addedKg: null }],
    ['4X10 50kg', { sets: 4, reps: 10, weightKg: 50, addedKg: null }],
    ['3 * 5 @ 102,5', { sets: 3, reps: 5, weightKg: 102.5, addedKg: null }],
    ['  3   x   8 @   62.5   kgs ', { sets: 3, reps: 8, weightKg: 62.5, addedKg: null }],
    ['3 x 8-10 @ 60', { sets: 3, reps: 8, weightKg: 60, addedKg: null }],
    ['3x12', { sets: 3, reps: 12, weightKg: null, addedKg: null }],
    ['3x8 +10 kg', { sets: 3, reps: 8, weightKg: null, addedKg: 10 }],
    ['3x8 @ +10', { sets: 3, reps: 8, weightKg: null, addedKg: 10 }],
    ['4x6 -20', { sets: 4, reps: 6, weightKg: null, addedKg: -20 }],
    ['4x6 −20kg', { sets: 4, reps: 6, weightKg: null, addedKg: -20 }],
    ['1x1@0', { sets: 1, reps: 1, weightKg: 0, addedKg: null }],
  ])('%s', (input, expected) => {
    expect(parseQuickLog(input)).toEqual(expected);
  });

  it.each([
    '',
    'bench',
    '4x',
    'x10',
    '0x10@50',
    '21x5',
    '3x0',
    '3x101',
    '3x10-8',
    '3x10 @',
    '3x10 +',
    '3x10@1001',
    '4x10@50 lbs',
    '4 10 50',
  ])('rejects %p', (input) => {
    expect(parseQuickLog(input)).toBeNull();
  });
});

describe('quickSets', () => {
  const q = (s: string) => parseQuickLog(s)!;
  it('a lift needs a plain load; dumbbells stay per hand', () => {
    expect(quickSets(q('2x5@100'), 'weight_reps', false)).toEqual([
      { setType: 'normal', weightKg: 100, perSide: false, addedOrAssistKg: null, reps: 5 },
      { setType: 'normal', weightKg: 100, perSide: false, addedOrAssistKg: null, reps: 5 },
    ]);
    expect(quickSets(q('1x10@20'), 'weight_reps', true)![0].perSide).toBe(true);
    expect(quickSets(q('3x12'), 'weight_reps', false)).toBeNull();
    expect(quickSets(q('3x8 +10'), 'weight_reps', false)).toBeNull();
  });
  it('bodyweight: none, added, assisted, or a bare number as added', () => {
    expect(quickSets(q('3x12'), 'bodyweight_reps', false)![0].addedOrAssistKg).toBeNull();
    expect(quickSets(q('3x8 +10'), 'bodyweight_reps', false)![0].addedOrAssistKg).toBe(10);
    expect(quickSets(q('3x8 -20'), 'bodyweight_reps', false)![0].addedOrAssistKg).toBe(-20);
    expect(quickSets(q('3x8@5'), 'bodyweight_reps', false)![0].addedOrAssistKg).toBe(5);
    expect(quickSets(q('3x8'), 'bodyweight_reps', false)).toHaveLength(3);
  });
  it('timed moves are not quick-logged', () => {
    expect(quickSets(q('3x60'), 'duration', false)).toBeNull();
  });
});
