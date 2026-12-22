import {
  finishedSession,
  focusConfigDefaults as config,
  focusConfigSchema,
  focusMinutesByDay,
  type FocusState,
  focusStateSchema,
  focusView,
  focusWeek,
  nextPhase,
  pauseFocus,
  resumeFocus,
  startFocus,
} from './focus';

const MIN = 60_000;
const T0 = new Date(2026, 11, 22, 10, 0).getTime();
const at = (min: number) => T0 + min * MIN;
const start = () => startFocus(config, T0, 'a');

describe('focusView', () => {
  it('derives the remaining time from the start instant', () => {
    expect(focusView(start(), at(10))).toEqual({
      status: 'running',
      elapsedMs: 10 * MIN,
      remainingMs: 15 * MIN,
      endsAt: at(25),
    });
    expect(focusView(start(), at(25) - 1).status).toBe('running');
    expect(focusView(start(), at(25))).toMatchObject({ status: 'done', remainingMs: 0 });
  });

  it('stays done at its own end after the app was dead for days', () => {
    expect(focusView(start(), at(3 * 24 * 60))).toEqual({
      status: 'done',
      elapsedMs: 25 * MIN,
      remainingMs: 0,
      endsAt: at(25),
    });
  });

  it('never goes negative when the clock is set back', () => {
    expect(focusView(start(), at(-60))).toMatchObject({ elapsedMs: 0, remainingMs: 25 * MIN });
  });
});

describe('pause and resume', () => {
  it('stops the clock however long the pause, over several pauses', () => {
    let s = pauseFocus({ ...start(), notificationId: 'n' }, at(10));
    expect(s.notificationId).toBeNull();
    expect(focusView(s, at(500))).toEqual({
      status: 'paused',
      elapsedMs: 10 * MIN,
      remainingMs: 15 * MIN,
      endsAt: null,
    });
    s = resumeFocus(s, at(30));
    expect(focusView(s, at(30)).endsAt).toBe(at(45));
    s = resumeFocus(pauseFocus(s, at(35)), at(40));
    expect(focusView(s, at(50))).toMatchObject({ status: 'done', endsAt: at(50) });
  });

  it('ignores a second pause, a pause after the end and a resume while running', () => {
    const paused = pauseFocus(start(), at(5));
    expect(pauseFocus(paused, at(9))).toBe(paused);
    const s = start();
    expect(pauseFocus(s, at(26))).toBe(s);
    expect(resumeFocus(s, at(5))).toBe(s);
  });
});

describe('nextPhase', () => {
  const run = (s: FocusState) => nextPhase(s, config, s.startedAt + s.lengthMin * MIN, 'n');

  it('takes a long break after 4 full focus phases, then starts a new cycle', () => {
    let s = start();
    const seen = [];
    for (let i = 0; i < 9; i++) {
      seen.push(`${s.phase}:${s.lengthMin}`);
      s = run(s);
    }
    expect(seen).toEqual([
      'focus:25',
      'short_break:5',
      'focus:25',
      'short_break:5',
      'focus:25',
      'short_break:5',
      'focus:25',
      'long_break:15',
      'focus:25',
    ]);
    expect(s).toMatchObject({ phase: 'short_break', rounds: 1 });
  });

  it('does not count a skipped focus, and starts unpaused at now with the same link', () => {
    const link = { kind: 'task', id: 't' } as const;
    const s = pauseFocus({ ...startFocus(config, T0, 'a', link), rounds: 3 }, at(10));
    expect(nextPhase(s, config, at(12), 'b')).toEqual({
      id: 'b',
      phase: 'short_break',
      lengthMin: 5,
      startedAt: at(12),
      pausedAt: null,
      pausedMs: 0,
      rounds: 3,
      link,
      notificationId: null,
    });
  });

  it('uses an edited config from the next phase on', () => {
    const edited = { ...config, focusMin: 50, shortBreakMin: 10 };
    const rest = nextPhase(start(), edited, at(25), 'b');
    expect(rest.lengthMin).toBe(10);
    expect(nextPhase(rest, edited, at(35), 'c').lengthMin).toBe(50);
  });
});

describe('finishedSession', () => {
  it('ends a phase that ran out at its own end, not when the app reopened', () => {
    expect(finishedSession(start(), at(600))).toEqual({
      id: 'a',
      day: '2026-12-22',
      startedAt: T0,
      endedAt: at(25),
      minutes: 25,
      link: null,
    });
  });

  it('keeps whole minutes of an early finish, without the paused time', () => {
    const s = pauseFocus(start(), at(10.9));
    expect(finishedSession(s, at(60))).toMatchObject({ minutes: 10, endedAt: at(10.9) });
    expect(finishedSession(resumeFocus(s, at(60)), at(62))).toMatchObject({
      minutes: 12,
      endedAt: at(62),
    });
  });

  it('is null under a minute and for breaks', () => {
    expect(finishedSession(start(), at(0.99))).toBeNull();
    expect(finishedSession(nextPhase(start(), config, at(25), 'b'), at(30))).toBeNull();
  });

  it('belongs to the day it started, across midnight and the year', () => {
    const s = startFocus(config, new Date(2026, 11, 31, 23, 50).getTime(), 'a');
    expect(finishedSession(s, new Date(2027, 0, 1, 0, 30).getTime())?.day).toBe('2026-12-31');
  });
});

describe('schemas', () => {
  it('accepts the defaults and rejects values out of range', () => {
    expect(focusConfigSchema.parse(config)).toEqual(config);
    for (const bad of [
      { focusMin: 0 },
      { focusMin: 181 },
      { shortBreakMin: 2.5 },
      { longEvery: 0 },
    ])
      expect(focusConfigSchema.safeParse({ ...config, ...bad }).success).toBe(false);
  });

  it('round-trips a running state through JSON', () => {
    const s = pauseFocus(startFocus(config, T0, 'a', { kind: 'problem', id: 'p' }), at(3));
    expect(focusStateSchema.parse(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});

describe('totals', () => {
  it('adds up days and the Monday–Sunday week around a year end', () => {
    const byDay = focusMinutesByDay([
      { day: '2026-12-27', minutes: 99 }, // the Sunday before
      { day: '2026-12-28', minutes: 25 },
      { day: '2026-12-28', minutes: 10 },
      { day: '2027-01-03', minutes: 5 },
      { day: '2027-01-04', minutes: 99 }, // the Monday after
    ]);
    expect(byDay.get('2026-12-28')).toBe(35);
    const week = focusWeek(byDay, '2027-01-01');
    expect(week.days.map((d) => d.minutes)).toEqual([35, 0, 0, 0, 0, 0, 5]);
    expect(week.total).toBe(40);
    expect(focusWeek(new Map(), '2027-01-01').total).toBe(0);
  });
});
