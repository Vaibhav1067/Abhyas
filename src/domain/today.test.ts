import { addDays, parseDay } from '@/utils/dates';

import { settingDefaults } from './settings';
import { EXAM_CATEGORY_ID, type TaskLite } from './tasks';
import {
  ahead,
  availableSections,
  boardRows,
  brief,
  briefParts,
  type BriefInput,
  greetingFor,
  gymStreak,
  habitsToday,
  longestStreak,
  moveSection,
  sectionOrder,
  SECTIONS,
  visibleSections,
} from './today';

const TODAY = '2026-12-16';
const back = (n: number) => addDays(TODAY, -n);
const all = settingDefaults.modules;

describe('sectionOrder', () => {
  it('is the default order with nothing stored', () => {
    expect(sectionOrder([])).toEqual(SECTIONS);
  });
  it('drops unknown and repeated keys and puts missing ones after their default neighbour', () => {
    expect(sectionOrder(['focus', 'moon', 'dsa', 'focus', 'protein'])).toEqual([
      'focus',
      'dsa',
      'streak',
      'session',
      'rituals',
      'water',
      'habits',
      'ahead',
      'protein',
    ]);
  });
});

describe('sections shown', () => {
  it('leaves out hidden ones and those of modules that are off', () => {
    const layout = { order: [], hidden: ['focus', 'moon'] };
    expect(visibleSections(layout, { ...all, protein: false, habits: false })).toEqual([
      'dsa',
      'streak',
      'session',
      'ahead',
    ]);
  });
  it('keeps the streak while any module with a streak is on', () => {
    const off = { gym: false, protein: false, dsa: false, habits: false, deadlines: true };
    expect(availableSections([], off)).toEqual(['ahead', 'focus']);
    expect(availableSections([], { ...off, gym: true })).toContain('streak');
  });
});

describe('moveSection', () => {
  it('swaps with the neighbour', () => {
    expect(moveSection([], all, 'dsa', -1).slice(0, 3)).toEqual(['dsa', 'protein', 'streak']);
  });
  it('jumps over sections that are switched off', () => {
    const modules = { ...all, gym: false };
    const next = moveSection([], modules, 'rituals', -1);
    expect(availableSections(next, modules).slice(0, 4)).toEqual([
      'protein',
      'dsa',
      'rituals',
      'streak',
    ]);
  });
  it('stays put at the ends', () => {
    expect(moveSection([], all, 'protein', -1)).toEqual(SECTIONS);
    expect(moveSection([], all, 'focus', 1)).toEqual(SECTIONS);
  });
});

describe('boardRows', () => {
  /** "protein2 | dsa1 streak1" */
  const draw = (keys: Parameters<typeof boardRows>[0]) =>
    boardRows(keys).map((r) =>
      r.map((col) => col.map((t) => `${t.key}${t.rows}`).join(' ')).join(' | '),
    );

  it('draws the approved board by default', () => {
    expect(draw(SECTIONS)).toEqual([
      'protein2 | dsa1 streak1',
      'session1',
      'rituals2 | water2',
      'habits1',
      'ahead1',
      'focus1',
    ]);
  });
  it('closes up without a tile', () => {
    expect(draw(['protein', 'streak', 'session', 'water'])).toEqual([
      'protein2 | streak2',
      'session1',
      'water2',
    ]);
    expect(draw(['dsa', 'streak', 'session'])).toEqual(['dsa1 | streak1', 'session1']);
    expect(draw(['dsa', 'water', 'streak'])).toEqual(['dsa2 | water2', 'streak1']);
    expect(draw([])).toEqual([]);
  });
  it('fills every row evenly and keeps every tile, whatever the order', () => {
    const keys = ['water', 'streak', 'protein', 'dsa', 'rituals', 'focus'] as const;
    const rows = boardRows(keys);
    expect(rows.flat(2).map((t) => t.key)).toEqual(keys);
    for (const cols of rows) {
      const heights = cols.map((col) => col.reduce((h, t) => h + t.rows, 0));
      expect(new Set(heights).size).toBe(1);
    }
  });
});

it('greets by the hour', () => {
  const at = [0, 3, 4, 11, 12, 16, 17, 21, 22].map(greetingFor);
  expect(at).toEqual([
    'late',
    'late',
    'morning',
    'morning',
    'afternoon',
    'afternoon',
    'evening',
    'evening',
    'late',
  ]);
});

describe('brief', () => {
  const off: BriefInput = {
    session: null,
    proteinLeftG: null,
    dsa: null,
    due: null,
    habitsLeft: null,
  };
  const dsa = { left: 0, reviews: 0, solvedToday: 0 };

  it('sums up the day', () => {
    const v = { ...off, session: { day: 'Push' }, proteinLeftG: 28 };
    expect(brief({ ...v, dsa: { ...dsa, left: 2, reviews: 1 } })).toBe(
      'Push day. 28 g of protein to go. Two problems, one review.',
    );
  });
  it('never says "day day"', () => {
    expect(brief({ ...off, session: { day: 'Leg Day' } })).toBe('Leg Day.');
  });
  it('says what is finished', () => {
    const v = { ...off, session: 'done' as const, proteinLeftG: 0 };
    expect(brief({ ...v, dsa: { ...dsa, solvedToday: 2 } })).toBe(
      'Workout done. Protein goal met. Problems done.',
    );
  });
  it('counts reviews alone, tasks due, and big numbers in digits', () => {
    expect(brief({ ...off, dsa: { ...dsa, reviews: 12 }, due: 1 })).toBe(
      '12 reviews. One task due.',
    );
  });
  it('mentions habits only when nothing else is there, and is never empty', () => {
    expect(brief({ ...off, habitsLeft: 3 })).toBe('Three rituals to go.');
    expect(brief({ ...off, session: 'rest', habitsLeft: 3 })).toBe('Rest day.');
    expect(brief(off)).toBe('A clear day.');
    expect(brief({ ...off, due: 0, habitsLeft: 0, dsa })).toBe('A clear day.');
  });
});

describe('briefParts', () => {
  const off: BriefInput = {
    session: null,
    proteinLeftG: null,
    dsa: null,
    due: null,
    habitsLeft: null,
  };
  it('tones what is still open and leaves the words around it plain', () => {
    const v: BriefInput = {
      ...off,
      session: { day: 'Push' },
      proteinLeftG: 28,
      dsa: { left: 2, reviews: 1, solvedToday: 0 },
      due: 1,
    };
    expect(briefParts(v)).toEqual([
      { text: 'Push day', tone: 'session' },
      { text: '.' },
      { text: ' ' },
      { text: '28 g of protein', tone: 'protein' },
      { text: ' to go.' },
      { text: ' ' },
      { text: 'Two problems', tone: 'dsa' },
      { text: ', ' },
      { text: 'one review', tone: 'dsa' },
      { text: '.' },
      { text: ' ' },
      { text: 'One task', tone: 'task' },
      { text: ' due.' },
    ]);
  });
  it('a running workout and rituals are open too; finished things are plain', () => {
    expect(briefParts({ ...off, session: 'running' })[0]).toEqual({
      text: 'Workout running',
      tone: 'session',
    });
    expect(briefParts({ ...off, habitsLeft: 1 })[0]).toEqual({ text: 'One ritual', tone: 'habit' });
    const dsa = { left: 0, reviews: 0, solvedToday: 1 };
    const done = briefParts({ ...off, session: 'done', proteinLeftG: 0, dsa });
    expect(done.some((p) => p.tone)).toBe(false);
  });
});

describe('gymStreak', () => {
  it('counts training days across rest days', () => {
    expect(gymStreak(new Set([TODAY, back(2), back(5)]), TODAY, 4)).toBe(3);
  });
  it('ends after more rest than the split leaves', () => {
    const days = new Set([back(1), back(5), back(10)]);
    // 5 days a week: at most 3 rest days in a row
    expect(gymStreak(days, TODAY, 5)).toBe(2);
    expect(gymStreak(days, TODAY, 3)).toBe(3);
  });
  it('today is still open', () => {
    expect(gymStreak(new Set([back(4)]), TODAY, 6)).toBe(1);
    expect(gymStreak(new Set([back(5)]), TODAY, 6)).toBe(0);
  });
  it('crosses a leap day and ignores days ahead', () => {
    expect(gymStreak(new Set(['2028-02-27', '2028-03-02']), '2028-03-02', 6)).toBe(2);
    expect(gymStreak(new Set([addDays(TODAY, 1)]), TODAY, 6)).toBe(0);
  });
});

it('longestStreak takes the first on a tie', () => {
  expect(longestStreak([])).toBeUndefined();
  expect(
    longestStreak([
      { key: 'gym', days: 2 },
      { key: 'protein', days: 5 },
      { key: 'dsa', days: 5 },
    ])?.key,
  ).toBe('protein');
});

describe('habitsToday', () => {
  const habit = (id: string, value?: number, p = {}) => ({
    id,
    type: 'yes_no' as const,
    targetCount: null,
    schedule: { kind: 'daily' as const },
    createdAt: parseDay(back(10)).getTime(),
    values: new Map<string, number>(value === undefined ? [] : [[TODAY, value]]),
    archived: false,
    isHabitOfWeek: false,
    ...p,
  });
  it('pins the habit of the week even when done, and folds the other done ones', () => {
    const v = habitsToday(
      [
        habit('a', 1),
        habit('b'),
        habit('star', 1, { isHabitOfWeek: true }),
        habit('old', 1, { archived: true }),
      ],
      TODAY,
    );
    expect(v.rows.map((h) => h.id)).toEqual(['star', 'b']);
    expect(v.done.map((h) => h.id)).toEqual(['a']);
    expect([v.doneCount, v.total]).toEqual([2, 3]);
  });
  it('keeps a habit logged off schedule, so it can be undone', () => {
    const sunday = { schedule: { kind: 'weekdays' as const, days: [7] } };
    expect(habitsToday([habit('off', 1, sunday), habit('x', undefined, sunday)], TODAY).total).toBe(
      1,
    );
  });
});

describe('ahead', () => {
  const now = parseDay(TODAY).getTime() + 12 * 3600_000;
  const task = (p: Partial<TaskLite>): TaskLite => ({
    categoryId: null,
    dueDay: null,
    dueTime: null,
    priority: 'med',
    isDeadline: false,
    completedAt: null,
    createdAt: 0,
    ...p,
  });
  it('late first, then by date; no undated, finished or exam rows; three at most', () => {
    const exam = task({ categoryId: EXAM_CATEGORY_ID, dueDay: addDays(TODAY, 14) });
    const late = task({ dueDay: back(1) });
    const [d1, d2, d3] = [1, 2, 3].map((n) => task({ dueDay: addDays(TODAY, n) }));
    const v = ahead(
      [d3, exam, d2, task({}), task({ dueDay: TODAY, completedAt: 1 }), late, d1],
      now,
    );
    expect(v.exam).toBe(exam);
    expect(v.next).toEqual([late, d1, d2]);
  });
  it('an exam 15 days out is an ordinary row', () => {
    const exam = task({ categoryId: EXAM_CATEGORY_ID, dueDay: addDays(TODAY, 15) });
    expect(ahead([exam], now)).toEqual({ exam: undefined, next: [exam] });
  });
});
