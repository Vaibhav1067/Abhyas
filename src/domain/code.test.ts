import {
  firstSolved,
  type LogInput,
  type LogLite,
  logProblem,
  matchProblems,
  needsRevisit,
  nextRevisit,
  problemUrl,
  revisitAfterLog,
  sheetProgress,
  slugify,
  solvedPerDay,
  solvedSplit,
  stopwatchMinutes,
  topicStats,
  typedProblem,
} from './code';

const log = (p: Partial<LogLite> & { problemId: string }): LogLite => ({
  day: '2026-12-19',
  status: 'solved_alone',
  confidence: 4,
  difficulty: 'medium',
  createdAt: 0,
  ...p,
});

describe('needsRevisit', () => {
  it('queues anything not solved alone, and shaky solves', () => {
    expect(needsRevisit('solved_alone', 5)).toBe(false);
    expect(needsRevisit('solved_alone', null)).toBe(false);
    expect(needsRevisit('solved_alone', 3)).toBe(true);
    expect(needsRevisit('solved_hint', 5)).toBe(true);
    expect(needsRevisit('saw_solution', null)).toBe(true);
    expect(needsRevisit('attempted', 1)).toBe(true);
  });
});

describe('nextRevisit', () => {
  it('nailed walks 1 → 3 → 7 → 14 → 30, then graduates', () => {
    expect(nextRevisit(1, 'nailed', '2026-12-19')).toEqual({
      intervalDays: 3,
      dueDay: '2026-12-22',
    });
    expect(nextRevisit(3, 'nailed', '2026-12-19')?.intervalDays).toBe(7);
    expect(nextRevisit(7, 'nailed', '2026-12-19')?.intervalDays).toBe(14);
    expect(nextRevisit(14, 'nailed', '2026-12-19')).toEqual({
      intervalDays: 30,
      dueDay: '2027-01-18',
    });
    expect(nextRevisit(30, 'nailed', '2026-12-19')).toBeNull();
  });

  it('struggled resets to tomorrow from any step', () => {
    expect(nextRevisit(14, 'struggled', '2028-02-28')).toEqual({
      intervalDays: 1,
      dueDay: '2028-02-29',
    });
  });

  it('an interval off the ladder moves to the next step up', () => {
    expect(nextRevisit(5, 'nailed', '2026-12-19')?.intervalDays).toBe(7);
  });

  it('schedules from the review day, not the old due day (a late review)', () => {
    expect(nextRevisit(3, 'nailed', '2027-01-31')?.dueDay).toBe('2027-02-07');
  });
});

describe('revisitAfterLog', () => {
  const shaky = { day: '2026-12-10', status: 'attempted', confidence: null } as const;
  const clean = { ...shaky, status: 'solved_alone' } as const;
  const start = { intervalDays: 1, dueDay: '2026-12-11' };

  it('starts the revisits after a shaky log, never after a clean one', () => {
    expect(revisitAfterLog(undefined, shaky)).toEqual(start);
    expect(revisitAfterLog(undefined, clean)).toBeNull();
  });
  it('resets a problem already on the ladder, unless it was reviewed after that day', () => {
    expect(revisitAfterLog({ intervalDays: 14, dueDay: '2026-12-20' }, shaky)).toEqual(start);
    expect(revisitAfterLog({ intervalDays: 3, dueDay: '2026-12-15' }, shaky)).toBeNull();
  });
  it('an edit moves only the revisit that log created', () => {
    const before = { ...shaky, day: '2026-12-08' };
    expect(revisitAfterLog({ intervalDays: 1, dueDay: '2026-12-09' }, shaky, before)).toEqual(
      start,
    );
    expect(revisitAfterLog({ intervalDays: 7, dueDay: '2026-12-16' }, shaky, before)).toBeNull();
    expect(revisitAfterLog(undefined, shaky, before)).toBeNull(); // graduated: stays out
    expect(revisitAfterLog(undefined, shaky, clean)).toEqual(start); // became shaky
  });
});

describe('solved counting', () => {
  const logs = [
    log({ problemId: 'a', day: '2026-12-10', status: 'attempted' }),
    log({ problemId: 'a', day: '2026-12-12', status: 'solved_hint', difficulty: 'easy' }),
    log({ problemId: 'a', day: '2026-12-15', status: 'solved_alone', difficulty: 'easy' }),
    log({ problemId: 'b', day: '2026-12-12', status: 'saw_solution', difficulty: 'hard' }),
    log({ problemId: 'c', day: '2026-12-15', difficulty: 'hard' }),
  ];

  it('counts distinct problems once, on the day first solved', () => {
    expect(firstSolved(logs).get('a')?.day).toBe('2026-12-12');
    expect(solvedPerDay(logs)).toEqual(
      new Map([
        ['2026-12-12', 1],
        ['2026-12-15', 1],
      ]),
    );
  });

  it('seeing the solution is not solving it', () => {
    expect(solvedSplit(logs)).toEqual({ total: 2, easy: 1, medium: 0, hard: 1 });
  });

  it('a backdated edit moves the first-solved day earlier', () => {
    const edited = [...logs, log({ problemId: 'c', day: '2026-11-30' })];
    expect(firstSolved(edited).get('c')?.day).toBe('2026-11-30');
  });
});

describe('topicStats', () => {
  it('uses each problem’s latest confidence and flags weak topics', () => {
    const logs = [
      log({ problemId: 'g1', confidence: 4, day: '2026-12-01' }),
      log({ problemId: 'g1', confidence: 2, day: '2026-12-10' }),
      log({ problemId: 'g2', confidence: 2 }),
      log({ problemId: 'a1', confidence: 5 }),
      log({ problemId: 'a2', confidence: null }),
    ];
    const tags = new Map([
      ['g1', ['Graphs', 'BFS/DFS']],
      ['g2', ['Graphs']],
      ['a1', ['Array']],
      ['a2', ['Array']],
    ]);
    const stats = topicStats(logs, tags);
    expect(stats.find((s) => s.topic === 'Graphs')).toEqual({
      topic: 'Graphs',
      count: 2,
      avgConfidence: 2,
      weak: true,
    });
    expect(stats.find((s) => s.topic === 'Array')).toMatchObject({
      count: 2,
      avgConfidence: 5,
      weak: false,
    });
    expect(stats.find((s) => s.topic === 'Tries')).toMatchObject({
      count: 0,
      avgConfidence: null,
      weak: false,
    });
    expect(stats).toHaveLength(22);
  });
});

describe('problems', () => {
  it('slugifies like LeetCode', () => {
    expect(slugify('Implement Trie (Prefix Tree)')).toBe('implement-trie-prefix-tree');
    expect(slugify('  Two   Sum II - Input Array Is Sorted ')).toBe(
      'two-sum-ii-input-array-is-sorted',
    );
    expect(problemUrl('3sum')).toBe('https://leetcode.com/problems/3sum/');
  });

  const list = [
    { lcNumber: 200, title: 'Number of Islands' },
    { lcNumber: 20, title: 'Valid Parentheses' },
    { lcNumber: 206, title: 'Reverse Linked List' },
    { lcNumber: 1, title: 'Two Sum' },
    { lcNumber: null, title: 'My own sum' },
  ];
  it('matches numbers by prefix in order, titles start-first', () => {
    expect(matchProblems(list, '20').map((p) => p.lcNumber)).toEqual([20, 200, 206]);
    expect(matchProblems(list, 'sum').map((p) => p.title)).toEqual(['Two Sum', 'My own sum']);
    expect(matchProblems(list, 'two').map((p) => p.title)).toEqual(['Two Sum']);
    expect(matchProblems(list, '   ')).toEqual([]);
  });
});

describe('typedProblem', () => {
  const list = [
    { lcNumber: 1, title: 'Two Sum', slug: 'two-sum' },
    { lcNumber: null, title: 'My Own', slug: 'my-own' },
  ];
  it('finds the known problem by number (either box) or by title', () => {
    expect(typedProblem(list, 'whatever', 1).match).toBe(list[0]);
    expect(typedProblem(list, ' 1 ', null)).toMatchObject({ title: 'Two Sum', lcNumber: 1 });
    expect(typedProblem(list, 'my own', null).match).toBe(list[1]);
  });
  it('digits alone are a number, never a title', () => {
    expect(typedProblem(list, '2000', null)).toEqual({ title: '', lcNumber: 2000 });
    expect(typedProblem(list, '132 Pattern', 456)).toEqual({
      title: '132 Pattern',
      lcNumber: 456,
    });
    expect(typedProblem(list, '', null)).toEqual({ title: '', lcNumber: null });
  });
});

describe('logProblem', () => {
  const v: LogInput = {
    problemId: null,
    lcNumber: 1,
    title: 'Two Sum',
    difficulty: 'easy',
    tags: [],
    day: '2026-12-19',
    status: 'solved_alone',
    language: 'Java',
    timeMin: 12,
    confidence: 4,
    pattern: '',
    notesMd: '',
  };
  it('accepts a complete log and an existing problem without a title', () => {
    expect(logProblem(v)).toBeNull();
    expect(logProblem({ ...v, problemId: 'x', title: '' })).toBeNull();
  });
  it('rejects a new problem without a title, bad numbers, times and confidences', () => {
    expect(logProblem({ ...v, title: '  ' })).toBe('title');
    expect(logProblem({ ...v, lcNumber: 0 })).toBe('number');
    expect(logProblem({ ...v, timeMin: 601 })).toBe('time');
    expect(logProblem({ ...v, timeMin: 2.5 })).toBe('time');
    expect(logProblem({ ...v, confidence: 6 })).toBe('confidence');
  });
});

describe('stopwatchMinutes', () => {
  it('rounds up, at least 1, capped', () => {
    expect(stopwatchMinutes(0, 20_000)).toBe(1);
    expect(stopwatchMinutes(0, 61_000)).toBe(2);
    expect(stopwatchMinutes(0, 24 * 3600_000)).toBe(600);
  });
});

describe('sheetProgress', () => {
  it('counts solved items per section in list order', () => {
    const items = [
      { section: 'Array', problemId: 'a' },
      { section: 'Array', problemId: 'b' },
      { section: 'Tree', problemId: 'c' },
    ];
    expect(sheetProgress(items, new Set(['b', 'c']))).toEqual([
      { section: 'Array', done: 1, total: 2 },
      { section: 'Tree', done: 1, total: 1 },
    ]);
  });
});
