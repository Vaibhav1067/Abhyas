import { burnUp, dailyAsk, dsaStreak, heatLevels, pace } from './pace';

const base = {
  solved: 0,
  solvedToday: 0,
  target: 100,
  startDay: '2027-01-01',
  startSolved: 0,
  targetDay: '2027-04-10', // 100 days, so the plan is 1 a day
  today: '2027-01-01',
};

describe('pace', () => {
  it('on the first day: on track, 1 a day, 100 days left', () => {
    expect(pace(base)).toEqual({
      remaining: 100,
      daysLeft: 100,
      perDay: 1,
      todayTarget: 1,
      delta: 0,
      status: 'onTrack',
    });
  });

  it('says behind by N and ahead by N against the plan at the start of today', () => {
    // day 11: the plan expects 10 done by this morning
    expect(pace({ ...base, today: '2027-01-11', solved: 7 })).toMatchObject({
      delta: -3,
      status: 'behind',
    });
    expect(pace({ ...base, today: '2027-01-11', solved: 14 })).toMatchObject({
      delta: 4,
      status: 'ahead',
    });
  });

  it("today's target is fixed for the day: solving today doesn't shrink it", () => {
    const morning = pace({ ...base, today: '2027-04-01', solved: 80 }); // 20 left, 10 days
    const evening = pace({ ...base, today: '2027-04-01', solved: 82, solvedToday: 2 });
    expect(morning.todayTarget).toBe(2);
    expect(evening.todayTarget).toBe(2);
    expect(evening.perDay).toBeCloseTo(1.8);
  });

  it('rounds today up: 7 left over 3 days is 3 today', () => {
    expect(pace({ ...base, today: '2027-04-08', solved: 93 }).todayTarget).toBe(3);
  });

  it('on the target day everything left is due today', () => {
    const p = pace({ ...base, today: '2027-04-10', solved: 95 });
    expect(p).toMatchObject({ daysLeft: 1, perDay: 5, todayTarget: 5 });
  });

  it('0 days left (target day passed): no division by zero, all remaining, overdue', () => {
    const p = pace({ ...base, today: '2027-04-20', solved: 90 });
    expect(p).toMatchObject({ daysLeft: 0, perDay: 10, todayTarget: 10, status: 'overdue' });
    expect(Number.isFinite(p.perDay)).toBe(true);
  });

  it('done once the target is reached, even past the date', () => {
    expect(pace({ ...base, today: '2027-05-01', solved: 120 })).toMatchObject({
      remaining: 0,
      todayTarget: 0,
      status: 'done',
    });
  });

  it('counts problems solved before the app in the plan baseline', () => {
    const p = pace({ ...base, startSolved: 50, solved: 50, today: '2027-01-01' });
    expect(p).toMatchObject({ delta: 0, status: 'onTrack', perDay: 0.5 });
  });

  it('a start day after the target day plans the full target at once', () => {
    const p = pace({ ...base, startDay: '2027-04-15', today: '2027-04-15', solved: 40 });
    expect(p).toMatchObject({ delta: -60, status: 'overdue' });
  });
});

describe('burnUp', () => {
  it('plan runs to the target day, actual stops today, both cumulative', () => {
    const p = { ...base, targetDay: '2027-01-05', target: 10, today: '2027-01-03' };
    const perDay = new Map([
      ['2026-12-20', 1], // backdated before the plan: counts from day one
      ['2027-01-02', 2],
      ['2027-01-03', 1],
    ]);
    expect(burnUp(p, perDay)).toEqual({ actual: [1, 3, 4], plan: [2, 4, 6, 8, 10] });
  });

  it('samples long plans but keeps today and the last day', () => {
    const p = { ...base, targetDay: '2027-12-31', target: 365, today: '2027-03-01' };
    const { actual, plan } = burnUp(p, new Map());
    expect(plan.length).toBeLessThanOrEqual(92);
    expect(plan[plan.length - 1]).toBe(365);
    expect(actual.length).toBeGreaterThan(0);
  });
});

describe('dsaStreak', () => {
  const days = new Set(['2027-02-26', '2027-02-27', '2027-02-28', '2027-03-01']);
  it('counts back from today across a month end', () => {
    expect(dsaStreak(days, '2027-03-01')).toBe(4);
  });
  it('is still alive while today has no log yet', () => {
    expect(dsaStreak(days, '2027-03-02')).toBe(4);
  });
  it('breaks after a whole missed day', () => {
    expect(dsaStreak(days, '2027-03-03')).toBe(0);
  });
  it('handles a leap day', () => {
    expect(dsaStreak(new Set(['2028-02-28', '2028-02-29', '2028-03-01']), '2028-03-01')).toBe(3);
  });
});

describe('heatLevels', () => {
  it('starts on a Monday, ends today and caps at 4', () => {
    const levels = heatLevels(
      new Map([
        ['2026-12-19', 6],
        ['2026-12-14', 1],
      ]),
      '2026-12-19', // a Saturday
      2,
    );
    expect(levels).toHaveLength(13); // Mon 7 Dec … Sat 19 Dec
    expect(levels[levels.length - 1]).toBe(4);
    expect(levels[7]).toBe(1);
  });
});

it('dailyAsk is the daily target, but one a day once the target date has passed', () => {
  const p = { solved: 47, solvedToday: 0, target: 200, startDay: '2026-12-01', startSolved: 0 };
  const on = (today: string) => pace({ ...p, targetDay: '2026-12-31', today });
  expect(on('2027-01-01').todayTarget).toBe(153);
  expect(dailyAsk(on('2027-01-01'))).toBe(1);
  expect(dailyAsk(on('2026-12-31'))).toBe(153);
  expect(dailyAsk(pace({ ...p, solved: 200, targetDay: '2026-12-31', today: '2027-01-01' }))).toBe(
    0,
  );
});
