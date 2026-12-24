/**
 * The Today board (spec §7.1): which sections show and how the bento packs them, the brief, the
 * greeting, streaks, and what habits and tasks to list. Pure: no React, no DB.
 */
import { strings } from '@/strings';
import { type DayKey, daysBetween } from '@/utils/dates';

import { type HabitLite, isDone, isDue } from './habits';
import type { ModuleKey, Modules } from './settings';
import { compareTasks, nextExam, type TaskLite } from './tasks';

// ─── sections ────────────────────────────────────────────────────────────────────────────────────

/** Every section in its default order. */
export const SECTIONS = [
  'protein',
  'dsa',
  'streak',
  'session',
  'rituals',
  'water',
  'habits',
  'ahead',
  'focus',
] as const;
export type SectionKey = (typeof SECTIONS)[number];

/** Plain strings: an older app reading a newer backup must not lose the whole layout. */
export type TodayLayout = { order: string[]; hidden: string[] };

/** The modules a section needs (any of them); none = always there. */
const NEEDS: Record<SectionKey, readonly ModuleKey[]> = {
  protein: ['protein'],
  dsa: ['dsa'],
  streak: ['gym', 'protein', 'dsa', 'habits'],
  session: ['gym'],
  rituals: ['habits'],
  water: ['protein'],
  habits: ['habits'],
  ahead: ['deadlines'],
  focus: [],
};

const isSection = (k: string): k is SectionKey => (SECTIONS as readonly string[]).includes(k);

/**
 * All sections in the stored order: unknown and repeated keys are dropped, and a missing one (added
 * in a later version) goes right after its default neighbour.
 */
export function sectionOrder(order: readonly string[]): SectionKey[] {
  const out = [...new Set(order.filter(isSection))];
  SECTIONS.forEach((key, i) => {
    if (!out.includes(key)) out.splice(i === 0 ? 0 : out.indexOf(SECTIONS[i - 1]) + 1, 0, key);
  });
  return out;
}

/** Sections whose module is on, hidden ones included: what the Settings list offers. */
export const availableSections = (order: readonly string[], modules: Modules): SectionKey[] =>
  sectionOrder(order).filter((k) => !NEEDS[k].length || NEEDS[k].some((m) => modules[m]));

export const visibleSections = (layout: TodayLayout, modules: Modules): SectionKey[] =>
  availableSections(layout.order, modules).filter((k) => !layout.hidden.includes(k));

/** Swaps a section with its neighbour among the available ones, past any that are switched off. */
export function moveSection(
  order: readonly string[],
  modules: Modules,
  key: SectionKey,
  dir: -1 | 1,
): SectionKey[] {
  const all = sectionOrder(order);
  const shown = availableSections(order, modules);
  const other = shown[shown.indexOf(key) + dir];
  if (!shown.includes(key) || !other) return all;
  return all.map((k) => (k === key ? other : k === other ? key : k));
}

/** Half-width tiles and their height in grid rows; the rest take the full width. */
const HALF: Partial<Record<SectionKey, 1 | 2>> = {
  protein: 2,
  dsa: 1,
  streak: 1,
  rituals: 2,
  water: 2,
};

export type BoardTile = { key: SectionKey; rows: 1 | 2 };
/** One or two columns of tiles; a single column spans the board. */
export type BoardRow = BoardTile[][];

/**
 * Packs sections into the 2-column grid with no holes: a tall tile sits beside another tall one or
 * two short ones, a short tile with no partner stretches, and a tile left alone takes the full row.
 */
export function boardRows(keys: readonly SectionKey[]): BoardRow[] {
  const out: BoardRow[] = [];
  for (let i = 0; i < keys.length;) {
    const [a, b, c] = keys.slice(i, i + 3);
    const [ha, hb, hc] = [HALF[a], b && HALF[b], c && HALF[c]];
    if (!ha || !hb) {
      out.push([[{ key: a, rows: ha ?? 1 }]]);
      i += 1;
    } else if (ha === 2 && hb === 1 && hc === 1) {
      out.push([
        [{ key: a, rows: 2 }],
        [
          { key: b, rows: 1 },
          { key: c, rows: 1 },
        ],
      ]);
      i += 3;
    } else {
      const rows = Math.max(ha, hb) as 1 | 2;
      out.push([[{ key: a, rows }], [{ key: b, rows }]]);
      i += 2;
    }
  }
  return out;
}

// ─── words ───────────────────────────────────────────────────────────────────────────────────────

export type Greeting = 'morning' | 'afternoon' | 'evening' | 'late';

export function greetingFor(hour: number): Greeting {
  if (hour < 4 || hour >= 22) return 'late';
  if (hour < 12) return 'morning';
  return hour < 17 ? 'afternoon' : 'evening';
}

/** Each part is null when its module is off. */
export type BriefInput = {
  /** `{ day }` = that split day is planned; null also when there is no split yet */
  session: 'running' | 'done' | 'rest' | 'skipped' | { day: string } | null;
  /** whole grams, from `proteinLeft` */
  proteinLeftG: number | null;
  dsa: { left: number; reviews: number; solvedToday: number } | null;
  /** open tasks due today or late */
  due: number | null;
  /** habits due today and not done */
  habitsLeft: number | null;
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** `tone` marks what is still open; words, punctuation and finished things have none. */
export type BriefPart = {
  text: string;
  tone?: 'session' | 'protein' | 'dsa' | 'task' | 'habit';
};

/** The brief in pieces, spaces and punctuation included: joined they are exactly `brief(v)`. */
export function briefParts(v: BriefInput): BriefPart[] {
  const b = strings.today.brief;
  const count = (n: number, word: readonly [string, string]) =>
    `${b.numbers[n] ?? n} ${word[n === 1 ? 0 : 1]}`;
  const out: BriefPart[][] = [];
  const session = (line: string) =>
    out.push([{ text: line.replace(/\.$/, ''), tone: 'session' }, { text: '.' }]);

  if (v.session === 'running') session(b.running);
  else if (typeof v.session === 'string') out.push([{ text: b[v.session] }]);
  else if (v.session) {
    const name = v.session.day.trim().replace(/\.$/, '');
    session(/\bday$/i.test(name) ? `${name}.` : b.dayOf(name));
  }

  if (v.proteinLeftG !== null)
    out.push(
      v.proteinLeftG > 0
        ? [{ text: b.protein(v.proteinLeftG), tone: 'protein' }, { text: b.toGo }]
        : [{ text: b.proteinMet }],
    );

  if (v.dsa) {
    const { left, reviews, solvedToday } = v.dsa;
    const problems = left > 0 && count(left, b.problem);
    const due = reviews > 0 && count(reviews, b.review);
    const line: BriefPart[] = [];
    if (problems) line.push({ text: capital(problems), tone: 'dsa' });
    if (problems && due) line.push({ text: ', ' });
    if (due) line.push({ text: problems ? due : capital(due), tone: 'dsa' });
    if (line.length) out.push([...line, { text: '.' }]);
    else if (solvedToday > 0) out.push([{ text: b.dsaDone }]);
  }

  if (v.due) out.push([{ text: capital(count(v.due, b.task)), tone: 'task' }, { text: b.due }]);
  // habits have their own list; they only speak up when nothing else does
  if (!out.length && v.habitsLeft)
    out.push([{ text: capital(count(v.habitsLeft, b.habit)), tone: 'habit' }, { text: b.toGo }]);
  if (!out.length) return [{ text: b.clear }];
  return out.flatMap((sentence, i) => (i ? [{ text: ' ' }, ...sentence] : sentence));
}

/** "Push day. 28 g of protein to go. Two problems, one review." */
export const brief = (v: BriefInput): string =>
  briefParts(v)
    .map((p) => p.text)
    .join('');

// ─── streaks ─────────────────────────────────────────────────────────────────────────────────────

/**
 * Training days in a row. Rest days don't break it and don't add: only more of them than the split
 * leaves in a week does (never fewer than 3). It needs no old plan, so editing the split or an
 * expired swap can't turn a past rest day into a miss.
 */
export function gymStreak(
  days: ReadonlySet<DayKey>,
  today: DayKey,
  trainingDaysPerWeek: number,
): number {
  const maxRest = Math.max(3, 7 - trainingDaysPerWeek);
  let n = 0;
  let next = today;
  for (const d of [...days]
    .filter((x) => x <= today)
    .sort()
    .reverse()) {
    if (daysBetween(d, next) - 1 > maxRest) break;
    n++;
    next = d;
  }
  return n;
}

/** shortcut: gym and protein streaks look back this far, so they top out here; raise it after that. */
export const STREAK_DAYS = 400;

export type Streak = { key: 'gym' | 'protein' | 'dsa' | 'habits'; days: number };

/** The longest streak, the first one on a tie; undefined with no streaks to track. */
export const longestStreak = (streaks: readonly Streak[]): Streak | undefined =>
  streaks.reduce<Streak | undefined>((a, b) => (a && a.days >= b.days ? a : b), undefined);

// ─── lists ───────────────────────────────────────────────────────────────────────────────────────

type TodayHabit = HabitLite & { archived: boolean; isHabitOfWeek: boolean };

/**
 * Today's habits. `rows` = still to do, with the habit of the week first and kept there once done;
 * `done` = the other finished ones, to collapse. A habit logged today counts even off schedule.
 */
export function habitsToday<T extends TodayHabit>(
  habits: readonly T[],
  today: DayKey,
): { rows: T[]; done: T[]; doneCount: number; total: number } {
  const due = habits.filter((h) => !h.archived && (isDue(h, today) || h.values.has(today)));
  const pinned = due.filter((h) => h.isHabitOfWeek);
  const rest = due.filter((h) => !h.isHabitOfWeek);
  return {
    rows: [...pinned, ...rest.filter((h) => !isDone(h, today))],
    done: rest.filter((h) => isDone(h, today)),
    doneCount: due.filter((h) => isDone(h, today)).length,
    total: due.length,
  };
}

/** The exam within 14 days, and the next open tasks with a date, late ones first. */
export function ahead<T extends TaskLite>(
  tasks: T[],
  now: number,
  max = 3,
): { exam: T | undefined; next: T[] } {
  const exam = nextExam(tasks, now);
  const next = tasks
    .filter((t) => t.completedAt === null && t.dueDay !== null && t !== exam)
    .sort(compareTasks)
    .slice(0, max);
  return { exam, next };
}
