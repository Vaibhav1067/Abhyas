import { workoutSummary } from './lifting';
import { type ReceiptExercise, receiptLines, receiptTotals } from './receipt';

type Set = ReceiptExercise['sets'][number];
const set = (weightKg: number | null, reps: number | null, extra: Partial<Set> = {}): Set => ({
  setType: 'normal',
  weightKg,
  perSide: false,
  addedOrAssistKg: null,
  reps,
  durationSec: null,
  completed: true,
  isPrWeight: false,
  isPrE1rm: false,
  isPrReps: false,
  ...extra,
});
const body = (kg: number | null, reps: number) => set(null, reps, { addedOrAssistKg: kg });
const timed = (durationSec: number | null, reps: number | null = null) =>
  set(null, reps, { durationSec });
const ex = (sets: Set[], type = 'weight_reps', extra: Partial<ReceiptExercise> = {}) => ({
  id: 'a',
  name: 'Bench press',
  type,
  primaryMuscle: 'chest',
  sets,
  ...extra,
});
const line = (sets: Set[], type?: string) => receiptLines([ex(sets, type)])[0];

describe('receiptLines', () => {
  it('matching sets read as sets × reps · load, warm-ups and unticked sets aside', () => {
    expect(
      line([
        set(20, 10, { setType: 'warmup' }),
        set(60, 8),
        set(60, 8),
        set(60, 8),
        set(70, 1, { completed: false }),
      ]),
    ).toEqual({
      id: 'a',
      name: 'Bench press',
      detail: '3 × 8 · 60 kg',
      volumeKg: 1440,
      isPr: false,
      sets: 3,
      muscle: 'chest',
    });
  });

  it('different sets read as the heaviest one, most reps first at the same load', () => {
    expect(line([set(60, 6), set(60, 8), set(50, 12)]).detail).toBe('3 sets · top 60 × 8');
  });

  it('per-side loads say so, because the volume counts both', () => {
    const side = { perSide: true };
    expect(line([set(20, 10, side), set(20, 10, side)])).toMatchObject({
      detail: '2 × 10 · 20 kg per side',
      volumeKg: 800,
    });
    expect(line([set(20, 10, side), set(22.5, 8, side)]).detail).toBe(
      '2 sets · top 22.5 × 8 per side',
    );
  });

  it.each([
    ['plain', [body(null, 12), body(0, 12)], '2 × 12', null],
    ['plain, mixed', [body(null, 12), body(null, 9)], '2 sets · top 12 reps', null],
    ['added', [body(10, 8), body(10, 8)], '2 × 8 · +10 kg', 160],
    ['assisted', [body(-20, 6), body(-20, 6)], '2 × 6 · −20 kg', null],
    ['assisted, mixed', [body(-20, 6), body(-15, 5)], '2 sets · top −15 × 5', null],
  ])('bodyweight, %s', (_name, sets, detail, volumeKg) => {
    expect(line(sets, 'bodyweight_reps')).toMatchObject({ detail, volumeKg });
  });

  it.each([
    ['same', [timed(45), timed(45)], '2 × 45 s', 2],
    // a template fills in reps for timed work too; they mean nothing here
    ['same, with reps', [timed(45, 12), timed(45)], '2 × 45 s', 2],
    ['mixed', [timed(45), timed(60)], '2 sets · top 60 s', 2],
    ['ticked without a time', [timed(null)], '', 0],
  ])('timed, %s', (_name, sets, detail, n) => {
    expect(line(sets, 'duration')).toMatchObject({ detail, volumeKg: null, sets: n });
  });

  it('a weight lift done without weight prints no kg', () => {
    expect(line([set(null, 15), set(0, 15)])).toMatchObject({ detail: '2 × 15', volumeKg: null });
  });

  it('a warm-up-only exercise is listed as one and counts for nothing', () => {
    const lines = receiptLines([ex([set(20, 10, { setType: 'warmup' })])]);
    expect(lines[0]).toMatchObject({
      detail: 'Warm-up · 1 × 10 · 20 kg',
      volumeKg: null,
      sets: 0,
    });
    expect(receiptTotals(lines)).toEqual({ sets: 0, muscles: [] });
  });

  it('marks a record of any kind', () => {
    expect(line([set(60, 8), set(60, 9, { isPrReps: true })]).isPr).toBe(true);
  });

  it('leaves out exercises with nothing ticked; an empty workout has no lines', () => {
    expect(receiptLines([ex([]), ex([set(60, 8, { completed: false })])])).toEqual([]);
    expect(receiptLines([])).toEqual([]);
    expect(receiptTotals([])).toEqual({ sets: 0, muscles: [] });
  });
});

it('the lines add up to the total, and timed sets are counted', () => {
  const list = [
    ex([set(62.5, 7), set(62.5, 7)]),
    ex([body(10, 8)], 'bodyweight_reps', { id: 'b', primaryMuscle: 'back' }),
    ex([timed(45), timed(45)], 'duration', { id: 'c', primaryMuscle: 'core' }),
  ];
  const lines = receiptLines(list);
  const sum = lines.reduce((t, l) => t + (l.volumeKg ?? 0), 0);
  expect(sum).toBe(workoutSummary(list, 0, 0).volumeKg);
  expect(receiptTotals(lines)).toEqual({ sets: 5, muscles: ['chest', 'back', 'core'] });
});
