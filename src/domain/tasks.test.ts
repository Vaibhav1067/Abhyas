import {
  categoryProblem,
  categoryView,
  countdown,
  deadlineReminders,
  doneView,
  EXAM_CATEGORY_ID,
  isSafeLink,
  isTime,
  nextExam,
  normalizeLink,
  type TaskInput,
  type TaskLite,
  taskProblem,
  todayView,
  upcomingView,
} from './tasks';

const at = (day: string, time = '12:00') => new Date(`${day}T${time}:00`).getTime();
const NOW = at('2026-12-22');

type T = TaskLite & { id: string };
const task = (id: string, p: Partial<TaskLite> = {}): T => ({
  id,
  categoryId: null,
  dueDay: null,
  dueTime: null,
  priority: 'med',
  isDeadline: false,
  completedAt: null,
  createdAt: 0,
  ...p,
});
const ids = (list: T[]) => list.map((t) => t.id);

describe('countdown', () => {
  const on = (dueDay: string | null, dueTime: string | null = null, now = NOW) =>
    countdown({ dueDay, dueTime }, now);

  it('counts calendar days without a due time, due all day', () => {
    expect(on(null)).toBeNull();
    expect(on('2026-12-24')).toEqual({ state: 'upcoming', days: 2, minutes: null });
    expect(on('2026-12-22', null, at('2026-12-22', '23:59'))?.state).toBe('today');
    expect(on('2026-12-22', null, at('2026-12-23', '00:00'))).toEqual({
      state: 'overdue',
      days: 1,
      minutes: null,
    });
  });

  it('uses the due time', () => {
    expect(on('2026-12-22', '17:00')).toEqual({ state: 'today', days: 0, minutes: 300 });
    expect(on('2026-12-22', '12:00')).toEqual({ state: 'today', days: 0, minutes: 0 });
    expect(on('2026-12-22', '11:30')).toEqual({ state: 'overdue', days: 0, minutes: 30 });
    // two hours away, but on tomorrow's date
    expect(on('2026-12-23', '01:00', at('2026-12-22', '23:00'))).toEqual({
      state: 'upcoming',
      days: 1,
      minutes: 120,
    });
  });

  it('crosses a leap day and a year', () => {
    expect(on('2028-03-01', null, at('2028-02-28'))?.days).toBe(2);
    expect(on('2027-01-01')?.days).toBe(10);
  });
});

describe('views', () => {
  const tasks = [
    task('undated'),
    task('later', { dueDay: '2027-01-02' }),
    task('tomorrow', { dueDay: '2026-12-23', categoryId: 'b' }),
    task('today-low', { dueDay: '2026-12-22', priority: 'low' }),
    task('today-high', { dueDay: '2026-12-22', priority: 'high', categoryId: 'b' }),
    task('today-17', { dueDay: '2026-12-22', dueTime: '17:00', priority: 'low' }),
    task('today-09', { dueDay: '2026-12-22', dueTime: '09:00' }),
    task('old', { dueDay: '2026-12-01', categoryId: 'gone' }),
    task('done-1', { dueDay: '2026-12-22', completedAt: 1 }),
    task('done-2', { completedAt: 2 }),
  ];

  it('today: late ones apart, then time, then priority', () => {
    const v = todayView(tasks, NOW);
    expect(ids(v.overdue)).toEqual(['old', 'today-09']);
    expect(ids(v.today)).toEqual(['today-17', 'today-high', 'today-low']);
  });

  it('upcoming: grouped by day, undated last', () => {
    expect(upcomingView(tasks, NOW).map((g) => [g.day, ids(g.tasks)])).toEqual([
      ['2026-12-23', ['tomorrow']],
      ['2027-01-02', ['later']],
      [null, ['undated']],
    ]);
  });

  it('by category: given order, no empty ones, unknown or none last', () => {
    const v = categoryView(tasks, [{ id: 'a' }, { id: 'b' }]);
    expect(v.map((g) => g.category?.id ?? null)).toEqual(['b', null]);
    expect(ids(v[0].tasks)).toEqual(['today-high', 'tomorrow']);
    expect(ids(v[1].tasks)).toContain('old');
    expect(v[1].tasks).toHaveLength(6);
  });

  it('done: latest first', () => expect(ids(doneView(tasks))).toEqual(['done-2', 'done-1']));

  it('breaks ties by age and leaves the input alone', () => {
    const pair = [task('new', { createdAt: 2 }), task('old', { createdAt: 1 })];
    expect(ids(upcomingView(pair, NOW)[0].tasks)).toEqual(['old', 'new']);
    expect(ids(pair)).toEqual(['new', 'old']);
  });
});

describe('nextExam', () => {
  const exam = (id: string, dueDay: string, p: Partial<TaskLite> = {}) =>
    task(id, { categoryId: EXAM_CATEGORY_ID, dueDay, ...p });

  it('takes the soonest open exam still ahead', () => {
    const list = [
      exam('later', '2026-12-30'),
      exam('soon', '2026-12-24'),
      exam('past', '2026-12-21'),
      exam('this-morning', '2026-12-22', { dueTime: '09:00' }),
      exam('done', '2026-12-23', { completedAt: 1 }),
      task('not-an-exam', { dueDay: '2026-12-22' }),
    ];
    expect(nextExam(list, NOW)?.id).toBe('soon');
  });

  it('looks exactly 14 days ahead', () => {
    expect(nextExam([exam('x', '2027-01-05')], NOW)?.id).toBe('x');
    expect(nextExam([exam('x', '2027-01-06')], NOW)).toBeUndefined();
  });
});

describe('deadlineReminders', () => {
  const MORNING = 8 * 60;
  const deadline = (dueDay: string | null, p: Partial<TaskLite> = {}) =>
    task('d', { dueDay, isDeadline: true, ...p });

  it('reminds 3 days before, 1 day before and that morning, across a year end', () => {
    expect(deadlineReminders(deadline('2027-01-02'), NOW, MORNING)).toEqual([
      { daysBefore: 3, at: at('2026-12-30', '08:00') },
      { daysBefore: 1, at: at('2027-01-01', '08:00') },
      { daysBefore: 0, at: at('2027-01-02', '08:00') },
    ]);
  });

  it('skips past instants, and a morning at or after the due time', () => {
    const days = (t: T, now = NOW) => deadlineReminders(t, now, MORNING).map((r) => r.daysBefore);
    expect(days(deadline('2026-12-24'))).toEqual([1, 0]);
    expect(days(deadline('2026-12-22'))).toEqual([]);
    expect(days(deadline('2026-12-23'), at('2026-12-22', '08:00'))).toEqual([0]);
    expect(days(deadline('2026-12-24', { dueTime: '08:00' }))).toEqual([1]);
  });

  it('is silent for plain, finished and undated tasks', () => {
    expect(deadlineReminders(deadline('2027-01-02', { isDeadline: false }), NOW, MORNING)).toEqual(
      [],
    );
    expect(deadlineReminders(deadline('2027-01-02', { completedAt: 1 }), NOW, MORNING)).toEqual([]);
    expect(deadlineReminders(deadline(null), NOW, MORNING)).toEqual([]);
  });
});

describe('form checks', () => {
  const input = (p: Partial<TaskInput> = {}): TaskInput => ({
    title: 'DBMS assignment',
    notes: '',
    categoryId: null,
    dueDay: null,
    dueTime: null,
    priority: 'med',
    isDeadline: false,
    link: '',
    subtasks: [],
    ...p,
  });

  it.each<[Partial<TaskInput>, ReturnType<typeof taskProblem>]>([
    [{}, null],
    [{ dueDay: '2028-02-29', dueTime: '23:59', isDeadline: true, link: ' https://a.in ' }, null],
    [{ title: '  ' }, 'title'],
    [{ title: 'x'.repeat(121) }, 'title'],
    [{ dueDay: '2027-02-29' }, 'day'],
    [{ dueDay: '22-12-2026' }, 'day'],
    [{ dueTime: '10:00' }, 'time'],
    [{ dueDay: '2026-12-22', dueTime: '9:00' }, 'time'],
    [{ isDeadline: true }, 'deadline'],
    [{ link: 'javascript:alert(1)' }, 'link'],
    [{ link: ' leetcode.com/problems ' }, null],
    [{ subtasks: [{ title: 'x'.repeat(121), done: false }] }, 'subtask'],
  ])('%j → %s', (p, problem) => expect(taskProblem(input(p))).toBe(problem));

  it('accepts only 24 h HH:mm', () => {
    expect(['00:00', '09:05', '23:59'].every(isTime)).toBe(true);
    expect(['24:00', '12:60', '9:05', '12:00 ', ''].some(isTime)).toBe(false);
  });

  it('accepts only plain http(s) links', () => {
    for (const ok of [
      'https://leetcode.com/problems/3sum/',
      'HTTP://localhost:3000?a=b@c#d',
      'https://medium.com/@someone/post',
    ])
      expect(isSafeLink(ok)).toBe(true);
    for (const bad of [
      'example.com',
      'https://',
      'file:///etc/hosts',
      'intent://x#Intent;end',
      'https://google.com@evil.com',
      'https://a b.com',
      'https://evil.com\\@google.com',
      'x\nhttps://a.in',
      `https://a.in/${'x'.repeat(2048)}`,
    ])
      expect(isSafeLink(bad)).toBe(false);
  });

  it('completes a bare domain and leaves everything else to validation', () => {
    expect(normalizeLink(' leetcode.com/problems/3sum ')).toBe(
      'https://leetcode.com/problems/3sum',
    );
    expect(normalizeLink('srm.edu.in:8080?a=1')).toBe('https://srm.edu.in:8080?a=1');
    for (const same of ['', 'http://a.in', 'javascript:alert(1)', 'me@a.in', 'notes', 'a.in b'])
      expect(normalizeLink(same)).toBe(same);
  });

  it('checks category names, ignoring case', () => {
    const others = [{ name: 'Personal' }];
    expect(categoryProblem({ name: 'Club', tone: 'dsa' }, others)).toBeNull();
    expect(categoryProblem({ name: ' personal ', tone: 'dsa' }, others)).toBe('duplicate');
    expect(categoryProblem({ name: ' ', tone: 'dsa' }, others)).toBe('name');
  });
});
