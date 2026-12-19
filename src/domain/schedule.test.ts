import {
  clearToday,
  markRest,
  missedSession,
  moveToTomorrow,
  nextRotationIndex,
  type PlanDay,
  planFor,
  type Program,
  pruneOverrides,
  rotationRestPassed,
  swapToday,
  weekDates,
} from './schedule';

// 2026-12-15 is a Tuesday
const TUE = '2026-12-15';
const day = (id: string, weekday: number | null, kind: PlanDay['kind'] = 'workout'): PlanDay => ({
  id,
  name: id,
  kind,
  weekday,
  sortOrder: weekday ?? 0,
});
const fixed: Program = {
  mode: 'fixed_weekdays',
  rotationIndex: 0,
  days: [
    day('chest', 1),
    day('back', 2),
    day('legs', 3),
    day('shoulders', 4),
    day('arms', 5),
    day('sat', 6, 'rest'),
    day('sun', 7, 'rest'),
  ],
};
const rotation: Program = {
  mode: 'rotation',
  rotationIndex: 1,
  days: [day('push', null), day('pull', null), day('legs', null), day('rest', null, 'rest')],
};
const planned = (p: Program, o: Parameters<typeof planFor>[1], date: string, today = TUE) => {
  const x = planFor(p, o, date, today);
  return x.kind === 'day' ? x.day.id : x.kind;
};

describe('planFor', () => {
  it('fixed weekdays: the day for the date’s weekday', () => {
    expect(planned(fixed, {}, TUE)).toBe('back');
    expect(planned(fixed, {}, '2026-12-19')).toBe('rest');
  });
  it('rotation: the current session today, then one per day ahead', () => {
    expect(planned(rotation, {}, TUE)).toBe('pull');
    expect(planned(rotation, {}, '2026-12-16')).toBe('legs');
    expect(planned(rotation, {}, '2026-12-17')).toBe('rest');
    expect(planned(rotation, {}, '2026-12-18')).toBe('push');
  });
  it('overrides win; a missing program day falls back to the plan', () => {
    expect(planned(fixed, { [TUE]: { kind: 'rest' } }, TUE)).toBe('rest');
    expect(planned(fixed, { [TUE]: { kind: 'skip' } }, TUE)).toBe('skipped');
    expect(planned(fixed, { [TUE]: { kind: 'day', programDayId: 'legs' } }, TUE)).toBe('legs');
    expect(planned(fixed, { [TUE]: { kind: 'day', programDayId: 'gone' } }, TUE)).toBe('back');
  });
  it('no days: nothing planned', () => {
    expect(planned({ ...fixed, days: [] }, {}, TUE)).toBe('none');
  });
});

describe('weekDates', () => {
  it('runs Monday to Sunday, across a month end', () => {
    expect(weekDates('2026-12-31')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });
});

describe('quick controls', () => {
  it('swap: legs today, back moves to Wednesday', () => {
    const o = swapToday(fixed, {}, TUE, 'legs');
    expect(planned(fixed, o, TUE)).toBe('legs');
    expect(planned(fixed, o, '2026-12-16')).toBe('back');
  });
  it('swap with a day earlier in the week does not rewrite the past', () => {
    const o = swapToday(fixed, {}, TUE, 'chest');
    expect(planned(fixed, o, TUE)).toBe('chest');
    expect(o['2026-12-14']).toBeUndefined();
  });
  it('swap in a rotation only changes today', () => {
    const o = swapToday(rotation, {}, TUE, 'legs');
    expect(o).toEqual({ [TUE]: { kind: 'day', programDayId: 'legs' } });
  });
  it('move to tomorrow: rest today, today’s session tomorrow', () => {
    const o = moveToTomorrow(fixed, {}, TUE);
    expect(planned(fixed, o, TUE)).toBe('rest');
    expect(planned(fixed, o, '2026-12-16')).toBe('back');
  });
  it('move to tomorrow in a rotation rests today and keeps the place', () => {
    expect(moveToTomorrow(rotation, {}, TUE)).toEqual({ [TUE]: { kind: 'rest' } });
  });
  it('rest and clear', () => {
    const o = markRest({}, TUE);
    expect(planned(fixed, o, TUE)).toBe('rest');
    expect(planned(fixed, clearToday(o, TUE), TUE)).toBe('back');
  });
  it('old overrides are pruned, recent and future kept', () => {
    const o = pruneOverrides(
      {
        '2026-11-01': { kind: 'rest' },
        '2026-12-10': { kind: 'rest' },
        '2026-12-20': { kind: 'rest' },
      },
      TUE,
    );
    expect(Object.keys(o)).toEqual(['2026-12-10', '2026-12-20']);
  });
});

describe('rotation', () => {
  it('wraps around', () => {
    expect(nextRotationIndex(3, 4)).toBe(0);
    expect(nextRotationIndex(1, 4)).toBe(2);
    expect(nextRotationIndex(0, 0)).toBe(0);
  });
  it('a rest day passes after one whole day on it', () => {
    expect(rotationRestPassed('2026-12-14', '2026-12-15')).toBe(false);
    expect(rotationRestPassed('2026-12-14', '2026-12-16')).toBe(true);
    expect(rotationRestPassed(null, TUE)).toBe(false);
  });
});

describe('missedSession', () => {
  const WED = '2026-12-16';
  it('offers yesterday’s missed session', () => {
    expect(missedSession(fixed, {}, WED, new Set(), null)).toEqual({
      date: TUE,
      day: expect.objectContaining({ id: 'back' }),
    });
  });
  it('not if it was trained, already offered, or today is done', () => {
    expect(missedSession(fixed, {}, WED, new Set([TUE]), null)).toBeNull();
    expect(missedSession(fixed, {}, WED, new Set(), TUE)).toBeNull();
    expect(missedSession(fixed, {}, WED, new Set([WED]), null)).toBeNull();
  });
  it('a day rested or skipped on purpose ends the search; planned rest days are looked past', () => {
    expect(missedSession(fixed, { [TUE]: { kind: 'skip' } }, WED, new Set(), null)).toBeNull();
    // Monday after a rest weekend: Friday (arms) is 3 days back
    expect(missedSession(fixed, {}, '2026-12-21', new Set(), null)?.day.id).toBe('arms');
  });
  it('never for a rotation', () => {
    expect(missedSession(rotation, {}, WED, new Set(), null)).toBeNull();
  });
});
