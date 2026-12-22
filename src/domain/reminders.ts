/**
 * Reminders (spec §9): the full list of notifications that should be scheduled for the coming days.
 * Pure: no React, no DB. A notification can't check anything when it fires, so today's conditions are
 * decided from what is logged now, and later days assume nothing will be; each new log plans again.
 */
import { strings } from '@/strings';
import {
  addDays,
  dayKey,
  type DayKey,
  daysBetween,
  isoWeekday,
  parseDay,
  weekStart,
} from '@/utils/dates';

import { wholeGrams } from './fuel';
import { isDayKey } from './goals';
import { type HabitLite, isDone, isDue } from './habits';
import { dailyAsk, pace, type PaceInput } from './pace';
import { type Overrides, type PlanDay, planFor, type Program } from './schedule';
import {
  type AppSettings,
  type Modules,
  type NotificationPrefs,
  settingDefaults,
} from './settings';
import { deadlineReminders, minuteOfDay, type TaskLite } from './tasks';

/** Days planned ahead, today included: always one weekly review, and quiet after a week away. */
export const HORIZON_DAYS = 7;
/** iOS keeps 64 pending notifications; the rest leaves room for the rest and focus timers. */
export const MAX_REMINDERS = 60;
/** The protein nudge fires only under this share of the goal. */
const PROTEIN_SHARE = 0.6;

const ROUTES = ['/', '/fuel', '/train', '/code', '/plan'] as const;
/** The review names its week: tapped on Monday it must still open the week that ended. */
const REVIEW = '/insights/review?week=';
export type ReminderRoute = (typeof ROUTES)[number] | `${typeof REVIEW}${DayKey}`;
const isMonday = (s: string) => isDayKey(s) && isoWeekday(s) === 1;
/** Notification data is untyped, so a tap only ever opens a route from this list. */
export const isReminderRoute = (r: unknown): r is ReminderRoute =>
  (ROUTES as readonly unknown[]).includes(r) ||
  (typeof r === 'string' && r.startsWith(REVIEW) && isMonday(r.slice(REVIEW.length)));

export type Reminder = {
  /** stable per occasion, so a changed reminder replaces its earlier version */
  key: string;
  at: number;
  title: string;
  body: string;
  route: ReminderRoute;
};

export type ReminderHabit = HabitLite & { id: string; name: string; reminderTime: string | null };
export type ReminderTask = Pick<TaskLite, 'dueDay' | 'dueTime' | 'isDeadline' | 'completedAt'> & {
  id: string;
  title: string;
};

export type ReminderData = {
  settings: Pick<AppSettings, 'onboarded' | 'modules' | 'notifications'>;
  proteinGoalG: number;
  /** eaten today */
  proteinG: number;
  /** one usual serving of each food the user picked as a favourite or logged lately */
  foods: { name: string; amount: string; proteinG: number }[];
  waterGoalMl: number;
  /** drunk today */
  waterMl: number;
  program: Program | null;
  overrides: Overrides;
  /** the split day of each workout started today; null = one without a split day */
  trainedToday: (string | null)[];
  dsa: Pick<PaceInput, 'solved' | 'solvedToday' | 'target' | 'targetDay'>;
  /** not archived */
  habits: ReminderHabit[];
  tasks: ReminderTask[];
};

const s = strings.reminders;

/** Quiet from `from` up to, not including, `to`; may wrap midnight. Equal ends = no quiet hours. */
export function inQuiet(minute: number, { from, to }: NotificationPrefs['quiet']): boolean {
  return from <= to ? minute >= from && minute < to : minute >= from || minute < to;
}

/** Every N hours while awake, counted from the end of quiet hours (or of the default ones). */
function waterMinutes(quiet: NotificationPrefs['quiet'], everyHours: number): number[] {
  const { from, to } = quiet.from === quiet.to ? settingDefaults.notifications.quiet : quiet;
  const awake = (from - to + 1440) % 1440;
  const out: number[] = [];
  for (let m = everyHours * 60; m < awake; m += everyHours * 60) out.push((to + m) % 1440);
  return out;
}

/** Is any reminder on for a module in use? Habits carry their own times and aren't counted. */
export const anyReminderOn = (p: NotificationPrefs, m: Modules): boolean =>
  p.morning.on ||
  p.weeklyReview.on ||
  (m.protein && (p.protein.on || p.water.on)) ||
  (m.gym && p.workout.on) ||
  (m.dsa && p.dsa.on) ||
  (m.deadlines && p.deadlines.on);

export function planReminders(data: ReminderData, now: number): Reminder[] {
  const { modules, notifications: prefs, onboarded } = data.settings;
  if (!onboarded) return [];
  const today = dayKey(now);
  const out: Reminder[] = [];
  const add = (key: string, day: DayKey, minute: number, r: Omit<Reminder, 'key' | 'at'>) => {
    // wall-clock minutes, so a clock change never shifts it
    const at = parseDay(day).setMinutes(minute);
    if (at > now && !inQuiet(minute, prefs.quiet)) out.push({ key: `${key}:${day}`, at, ...r });
  };

  const { program, overrides, trainedToday } = data;
  // A rotation waits at its first undone workout; only rest days pass by themselves, one a day. Once
  // today's session is done, skipped or rested, its index already stands for tomorrow.
  const n = program?.days.length ?? 0;
  const last = program && n ? program.days[(program.rotationIndex + n - 1) % n].id : null;
  const settled =
    overrides[today]?.kind === 'rest' ||
    overrides[today]?.kind === 'skip' ||
    trainedToday.includes(last);
  const from = settled ? addDays(today, 1) : today;
  let restsAhead = 0;
  while (
    program &&
    restsAhead < n &&
    program.days[(program.rotationIndex + restsAhead) % n].kind === 'rest'
  )
    restsAhead++;
  /** the split day planned on a day, 'rest', or null for nothing (or already trained) */
  const session = (day: DayKey): PlanDay | 'rest' | null => {
    if (!modules.gym || !program || (day === today && trainedToday.length)) return null;
    const passed = Math.min(restsAhead, Math.max(0, daysBetween(from, day)));
    const then = { ...program, rotationIndex: program.rotationIndex + passed };
    const plan = planFor(then, overrides, day, day);
    return plan.kind === 'day' ? plan.day : plan.kind === 'rest' ? 'rest' : null;
  };
  /** problems still open on a day */
  const problemsLeft = (day: DayKey): number => {
    if (!modules.dsa) return 0;
    const solvedToday = day === today ? data.dsa.solvedToday : 0;
    const p = pace({ ...data.dsa, solvedToday, startDay: today, startSolved: 0, today: day });
    // past the target date "everything left" is no daily target: one problem is
    return Math.max(0, dailyAsk(p) - solvedToday);
  };

  for (let i = 0; i < HORIZON_DAYS; i++) {
    const day = addDays(today, i);
    const plan = session(day);
    const problems = problemsLeft(day);

    if (prefs.morning.on) {
      const sunday = addDays(weekStart(day), 6);
      const due = modules.deadlines
        ? data.tasks.filter(
            (t) =>
              t.isDeadline &&
              t.completedAt === null &&
              t.dueDay !== null &&
              t.dueDay >= day &&
              t.dueDay <= sunday,
          ).length
        : 0;
      const parts = [
        plan === 'rest' ? s.rest : plan?.name,
        modules.protein && data.proteinGoalG > 0 && s.proteinGoal(data.proteinGoalG),
        problems > 0 && s.problems(problems),
        due > 0 && s.deadlinesThisWeek(due),
      ].filter(Boolean);
      const body = parts.join(' · ') || s.morningEmpty;
      add('morning', day, prefs.morning.at, { title: s.morning, body, route: '/' });
    }

    const eaten = i === 0 ? data.proteinG : 0;
    if (
      modules.protein &&
      prefs.protein.on &&
      wholeGrams(eaten) < data.proteinGoalG * PROTEIN_SHARE
    ) {
      const soFar = wholeGrams(eaten);
      const lines = [
        soFar > 0 ? s.proteinSoFar(soFar, data.proteinGoalG) : s.proteinNone(data.proteinGoalG),
      ];
      const best = data.foods.reduce<ReminderData['foods'][number] | null>(
        (a, f) => (f.proteinG > (a?.proteinG ?? 0) ? f : a),
        null,
      );
      const total = wholeGrams(eaten + (best?.proteinG ?? 0));
      if (best && total > soFar) lines.push(s.proteinFood(best.name, best.amount, total));
      add('protein', day, prefs.protein.at, {
        title: s.protein,
        body: lines.join(' '),
        route: '/fuel',
      });
    }

    if (modules.protein && prefs.water.on && (i > 0 || data.waterMl < data.waterGoalMl))
      for (const minute of waterMinutes(prefs.quiet, prefs.water.everyHours))
        add(`water-${minute}`, day, minute, { title: s.water, body: s.waterBody, route: '/fuel' });

    if (prefs.workout.on && plan && plan !== 'rest' && plan.kind === 'workout')
      add('workout', day, prefs.workout.at, {
        title: s.workout(plan.name),
        body: s.workoutBody,
        route: '/train',
      });

    if (prefs.dsa.on && problems > 0)
      add('dsa', day, prefs.dsa.at, { title: s.dsa(problems), body: s.dsaBody, route: '/code' });

    if (modules.habits)
      for (const h of data.habits)
        if (h.reminderTime && isDue(h, day) && !isDone(h, day))
          add(`habit-${h.id}`, day, minuteOfDay(h.reminderTime), {
            title: h.name,
            body: s.habitBody,
            route: '/plan',
          });

    if (prefs.weeklyReview.on && isoWeekday(day) === 7)
      add('review', day, prefs.weeklyReview.at, {
        title: s.weeklyReview,
        body: s.weeklyReviewBody,
        route: `${REVIEW}${weekStart(day)}`,
      });
  }

  if (modules.deadlines && prefs.deadlines.on)
    for (const t of data.tasks)
      for (const { daysBefore, at } of deadlineReminders(t, now, prefs.morning.at)) {
        const day = dayKey(at);
        if (day >= addDays(today, HORIZON_DAYS)) continue;
        const due = s.due[daysBefore];
        add(`deadline-${t.id}`, day, prefs.morning.at, {
          title: t.title,
          body: t.dueTime ? s.dueAt(due, t.dueTime) : due,
          route: '/plan',
        });
      }

  const byTime = (a: Reminder, b: Reminder) => a.at - b.at || (a.key < b.key ? -1 : 1);
  const isWater = (r: Reminder) => r.key.startsWith('water-');
  out.sort(byTime);
  // frequent water reminders only fill the room the others leave
  return [...out.filter((r) => !isWater(r)), ...out.filter(isWater)]
    .slice(0, MAX_REMINDERS)
    .sort(byTime);
}
