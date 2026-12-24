import { type FlowExercise, nextSet } from './workoutFlow';

/** `ex('a', 'W10')`: an open warm-up, a done set and an open one (ids a1, a2, a3). */
const ex = (id: string, done: string, supersetGroup: number | null = null): FlowExercise => ({
  id,
  supersetGroup,
  sets: [...done].map((d, i) => ({
    id: `${id}${i + 1}`,
    setType: d === 'W' ? 'warmup' : 'normal',
    completed: d === '1',
  })),
});
const next = (list: FlowExercise[], after?: string) => nextSet(list, after)?.setId ?? null;

describe('nextSet', () => {
  it('starts at the first open set', () => {
    expect(nextSet([ex('a', '00'), ex('b', '00')])).toEqual({ exerciseId: 'a', setId: 'a1' });
    expect(next([ex('a', '11'), ex('b', '10')])).toBe('b2');
  });

  it('stays on an exercise until its sets are done, then moves on', () => {
    expect(next([ex('a', '10'), ex('b', '00')], 'a')).toBe('a2');
    expect(next([ex('a', '11'), ex('b', '00')], 'a')).toBe('b1');
  });

  it('walks a superset by rounds, with uneven set counts', () => {
    const order: (string | null)[] = [];
    const done = new Set<string>();
    let after: string | undefined;
    for (let i = 0; i < 7; i++) {
      const list = [ex('a', '000', 1), ex('b', '00', 1), ex('c', '0')].map((e) => ({
        ...e,
        sets: e.sets.map((s) => ({ ...s, completed: done.has(s.id) })),
      }));
      const n = nextSet(list, after);
      order.push(n?.setId ?? null);
      if (!n) break;
      done.add(n.setId);
      after = n.exerciseId;
    }
    expect(order).toEqual(['a1', 'b1', 'a2', 'b2', 'a3', 'c1', null]);
  });

  it('does every warm-up of a superset before its rounds', () => {
    const order: (string | null)[] = [];
    const done = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const list = [ex('a', 'WW00', 1), ex('b', '00', 1)].map((e) => ({
        ...e,
        sets: e.sets.map((s) => ({ ...s, completed: done.has(s.id) })),
      }));
      const id = next(list, 'a');
      order.push(id);
      if (id) done.add(id);
    }
    expect(order).toEqual(['a1', 'a2', 'a3', 'b1', 'a4', 'b2']);
  });

  it('enters a later superset at its open round', () => {
    expect(next([ex('x', '1'), ex('a', '10', 2), ex('b', '00', 2)], 'x')).toBe('b1');
  });

  it('skips finished exercises and ones without sets', () => {
    expect(next([ex('a', '1'), ex('b', '1'), ex('c', ''), ex('d', '0')], 'a')).toBe('d1');
  });

  it('wraps to an earlier exercise left open', () => {
    expect(next([ex('a', '10'), ex('b', '11'), ex('c', '1')], 'c')).toBe('a2');
  });

  it('starts from the top when the exercise just ticked is gone', () => {
    expect(next([ex('a', '1'), ex('b', '0')], 'gone')).toBe('b1');
  });

  it('is null when nothing is left', () => {
    expect(nextSet([])).toBeNull();
    expect(nextSet([ex('a', '11'), ex('b', '')], 'a')).toBeNull();
  });
});
