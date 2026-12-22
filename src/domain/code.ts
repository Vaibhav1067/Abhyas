/**
 * Code (DSA) logic: problem logs, "solved" counting, spaced-repetition revisits, topic coverage,
 * the bundled-list search and curated sheet progress. Pure: no React, no DB.
 */
import { addDays, type DayKey } from '@/utils/dates';

/** Topic tags from spec §7.4, in display order. */
export const TOPICS = [
  'Array',
  'String',
  'Hashing',
  'Two Pointers',
  'Sliding Window',
  'Stack',
  'Binary Search',
  'Linked List',
  'Trees',
  'BST',
  'Heap',
  'Graphs',
  'BFS/DFS',
  'Union-Find',
  'Greedy',
  'Backtracking',
  'DP 1D',
  'DP 2D',
  'Tries',
  'Intervals',
  'Bit Manipulation',
  'Math',
] as const;
export type Topic = (typeof TOPICS)[number];

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const LOG_STATUSES = ['solved_alone', 'solved_hint', 'saw_solution', 'attempted'] as const;
export type LogStatus = (typeof LOG_STATUSES)[number];

export const CONFIDENCES = [1, 2, 3, 4, 5] as const;

/** "Solved" = solved alone or with a hint; seeing the solution or only attempting is not. */
export const isSolved = (s: LogStatus) => s === 'solved_alone' || s === 'solved_hint';

// ─── spaced repetition ───────────────────────────────────────────────────────────────────────────

/** Revisit intervals in days (spec §7.4). Nailing the last one graduates the problem. */
export const REVISIT_STEPS = [1, 3, 7, 14, 30] as const;

/** Not solved alone, or solved with confidence ≤ 3: comes back for a revisit. */
export const needsRevisit = (status: LogStatus, confidence: number | null) =>
  status !== 'solved_alone' || (confidence != null && confidence <= 3);

/**
 * The next revisit after a review on `today`: "nailed" moves up one step, "struggled" starts
 * again at 1 day. Null = nailed at the last step: off the queue.
 */
export function nextRevisit(
  intervalDays: number,
  result: 'nailed' | 'struggled',
  today: DayKey,
): { intervalDays: number; dueDay: DayKey } | null {
  const next = result === 'struggled' ? 1 : REVISIT_STEPS.find((s) => s > intervalDays);
  if (next === undefined) return null;
  return { intervalDays: next, dueDay: addDays(today, next) };
}

type Attempt = { day: DayKey; status: LogStatus; confidence: number | null };

/**
 * What saving a log does to its problem's place in the queue: a shaky log starts it again from the
 * day after, unless the problem was reviewed later than that. `before` = the log prior to an edit:
 * one that was already shaky only moves the revisit it created. Null = leave the queue alone.
 */
export function revisitAfterLog(
  queued: { intervalDays: number; dueDay: DayKey } | undefined,
  log: Attempt,
  before?: Attempt,
): { intervalDays: number; dueDay: DayKey } | null {
  if (!needsRevisit(log.status, log.confidence)) return null;
  const lastSeen = queued && addDays(queued.dueDay, -queued.intervalDays);
  const applies =
    before && needsRevisit(before.status, before.confidence)
      ? queued?.intervalDays === 1 && lastSeen === before.day
      : !lastSeen || log.day >= lastSeen;
  return applies ? { intervalDays: 1, dueDay: addDays(log.day, 1) } : null;
}

// ─── solved counting ─────────────────────────────────────────────────────────────────────────────

export type LogLite = {
  problemId: string;
  day: DayKey;
  status: LogStatus;
  confidence: number | null;
  difficulty: Difficulty;
  createdAt: number;
};

/** Each solved problem with the day it was first solved (later re-solves don't count again). */
export function firstSolved(logs: LogLite[]): Map<string, { day: DayKey; difficulty: Difficulty }> {
  const out = new Map<string, { day: DayKey; difficulty: Difficulty }>();
  for (const l of logs) {
    if (!isSolved(l.status)) continue;
    const prev = out.get(l.problemId);
    if (!prev || l.day < prev.day) out.set(l.problemId, { day: l.day, difficulty: l.difficulty });
  }
  return out;
}

export type SolvedSplit = { total: number; easy: number; medium: number; hard: number };

/** Distinct solved problems by difficulty (the problem's current difficulty). */
export function solvedSplit(logs: LogLite[]): SolvedSplit {
  const out: SolvedSplit = { total: 0, easy: 0, medium: 0, hard: 0 };
  const latestDifficulty = new Map(logs.map((l) => [l.problemId, l.difficulty]));
  for (const id of firstSolved(logs).keys()) {
    out.total++;
    out[latestDifficulty.get(id) ?? 'medium']++;
  }
  return out;
}

/** Problems first solved on each day. */
export function solvedPerDay(logs: LogLite[]): Map<DayKey, number> {
  const out = new Map<DayKey, number>();
  for (const { day } of firstSolved(logs).values()) out.set(day, (out.get(day) ?? 0) + 1);
  return out;
}

/** The newest log of each problem (by day, then entry time). */
export function latestByProblem<T extends LogLite>(logs: T[]): Map<string, T> {
  const out = new Map<string, T>();
  for (const l of logs) {
    const prev = out.get(l.problemId);
    if (!prev || l.day > prev.day || (l.day === prev.day && l.createdAt > prev.createdAt))
      out.set(l.problemId, l);
  }
  return out;
}

// ─── topic coverage ──────────────────────────────────────────────────────────────────────────────

export type TopicStat = {
  topic: Topic;
  /** distinct logged problems with this tag */
  count: number;
  /** of each problem's latest confidence; null when none was given */
  avgConfidence: number | null;
  /** practised but shaky: average confidence below 3 */
  weak: boolean;
};

/** Coverage per spec topic, from each logged problem's tags and its latest log. */
export function topicStats(logs: LogLite[], tagsByProblem: Map<string, string[]>): TopicStat[] {
  const acc = new Map<string, { count: number; sum: number; rated: number }>();
  for (const l of latestByProblem(logs).values()) {
    for (const tag of tagsByProblem.get(l.problemId) ?? []) {
      const a = acc.get(tag) ?? { count: 0, sum: 0, rated: 0 };
      a.count++;
      if (l.confidence != null) {
        a.sum += l.confidence;
        a.rated++;
      }
      acc.set(tag, a);
    }
  }
  return TOPICS.map((topic) => {
    const a = acc.get(topic);
    const avg = a?.rated ? Math.round((a.sum / a.rated) * 10) / 10 : null;
    return { topic, count: a?.count ?? 0, avgConfidence: avg, weak: avg !== null && avg < 3 };
  });
}

// ─── problems: search, slug, link ────────────────────────────────────────────────────────────────

/** LeetCode-style slug: "Implement Trie (Prefix Tree)" → "implement-trie-prefix-tree". */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-');
}

export const problemUrl = (slug: string) => `https://leetcode.com/problems/${slug}/`;

type Searchable = { lcNumber: number | null; title: string };

/**
 * Autocomplete: digits match the problem number's start ("20" → 20, 200, 206), words match the
 * title (start of title first, then anywhere). Small list (bundled + logged), searched in memory.
 */
export function matchProblems<T extends Searchable>(list: T[], query: string, limit = 6): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  if (/^\d+$/.test(q)) {
    return list
      .filter((p) => p.lcNumber != null && String(p.lcNumber).startsWith(q))
      .sort((a, b) => (a.lcNumber ?? 0) - (b.lcNumber ?? 0))
      .slice(0, limit);
  }
  const starts: T[] = [];
  const contains: T[] = [];
  for (const p of list) {
    const t = p.title.toLowerCase();
    if (t.startsWith(q)) starts.push(p);
    else if (t.includes(q)) contains.push(p);
  }
  return [...starts, ...contains].slice(0, limit);
}

/**
 * What the user typed without picking a suggestion: digits in the title box are a number, and
 * `match` is the known problem it will be saved to (same number, else same slug).
 */
export function typedProblem<T extends Searchable & { slug: string | null }>(
  list: T[],
  title: string,
  number: number | null,
): { title: string; lcNumber: number | null; match?: T } {
  const digits = /^\d+$/.test(title.trim());
  const lcNumber = number ?? (digits ? Number(title.trim()) : null);
  const slug = digits ? '' : slugify(title);
  const match =
    (lcNumber != null ? list.find((p) => p.lcNumber === lcNumber) : undefined) ??
    (slug ? list.find((p) => p.slug === slug) : undefined);
  return match
    ? { title: match.title, lcNumber: match.lcNumber, match }
    : { title: digits ? '' : title, lcNumber };
}

// ─── log form ────────────────────────────────────────────────────────────────────────────────────

export const MAX_TIME_MIN = 600;
export const MAX_TITLE = 120;

export type LogInput = {
  /** an existing problem (picked from the list, or the one being edited); null = new problem */
  problemId: string | null;
  lcNumber: number | null;
  title: string;
  difficulty: Difficulty;
  tags: string[];
  day: DayKey;
  status: LogStatus;
  language: string;
  timeMin: number | null;
  confidence: number | null;
  pattern: string;
  notesMd: string;
};

export type LogProblem = 'title' | 'number' | 'time' | 'confidence';

/** What stops a log from saving, or null. */
export function logProblem(v: LogInput): LogProblem | null {
  if (!v.problemId && !v.title.trim()) return 'title';
  if (v.title.length > MAX_TITLE) return 'title';
  if (v.lcNumber != null && !(Number.isInteger(v.lcNumber) && v.lcNumber > 0 && v.lcNumber < 1e5))
    return 'number';
  if (
    v.timeMin != null &&
    !(Number.isInteger(v.timeMin) && v.timeMin >= 0 && v.timeMin <= MAX_TIME_MIN)
  )
    return 'time';
  if (v.confidence != null && !CONFIDENCES.includes(v.confidence as 1)) return 'confidence';
  return null;
}

/** Stopwatch minutes from a start instant, rounded up so a 20 s solve still counts 1 min. */
export const stopwatchMinutes = (startedAt: number, now: number) =>
  Math.min(MAX_TIME_MIN, Math.max(1, Math.ceil((now - startedAt) / 60_000)));

// ─── curated sheets ──────────────────────────────────────────────────────────────────────────────

export type SheetSection = { section: string; done: number; total: number };

/** Progress per section, sections in list order; an item is done once its problem is solved. */
export function sheetProgress(
  items: { section: string | null; problemId: string }[],
  solved: Set<string>,
): SheetSection[] {
  const out = new Map<string, SheetSection>();
  for (const it of items) {
    const key = it.section ?? '';
    const s = out.get(key) ?? { section: key, done: 0, total: 0 };
    s.total++;
    if (solved.has(it.problemId)) s.done++;
    out.set(key, s);
  }
  return [...out.values()];
}
