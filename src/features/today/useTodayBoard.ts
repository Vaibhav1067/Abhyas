import { useEffect, useMemo } from 'react';

import { solvedPerDay, solvedSplit } from '@/domain/code';
import { proteinHistory, proteinLeft, sumNutrients } from '@/domain/fuel';
import { habitStats, isDone } from '@/domain/habits';
import { volume } from '@/domain/lifting';
import { mochiPose } from '@/domain/mochi';
import { dailyAsk, dsaStreak, pace } from '@/domain/pace';
import { isDeloadWeek } from '@/domain/progress';
import { planFor, type Program } from '@/domain/schedule';
import type { AppSettings } from '@/domain/settings';
import { trainingDaysPerWeek } from '@/domain/split';
import { todayView } from '@/domain/tasks';
import { estimateMinutes } from '@/domain/templates';
import {
  ahead,
  gymStreak,
  habitsToday,
  longestStreak,
  type Streak,
  STREAK_DAYS,
} from '@/domain/today';
import { useDsaPlan, useLogs, useRevisits } from '@/features/code/repo';
import { attempt } from '@/features/fuel/attempt';
import { useDayEntries, useDayWater, useGoalsOn, useProteinByDay } from '@/features/fuel/repo';
import { useHabits } from '@/features/habits/repo';
import { useTasks } from '@/features/tasks/repo';
import {
  ensureDayTemplates,
  syncRotation,
  useActivePlan,
  useActiveWorkout,
  useDoneSets,
  useWorkoutsBetween,
} from '@/features/train/repo';
import { addDays, type DayKey } from '@/utils/dates';

import { nextThing } from './nextThing';

export type Session =
  | { kind: 'running' | 'rest' | 'skipped' | 'free' | 'noSplit' }
  | { kind: 'done'; id: string; minutes: number; volumeKg: number; bests: number }
  | {
      kind: 'day';
      dayId: string;
      name: string;
      exercises: number;
      minutes: number;
      deload: boolean;
    };

function useSession(today: DayKey, settings: AppSettings) {
  const plan = useActivePlan();
  const running = useActiveWorkout();
  const recent = useWorkoutsBetween(addDays(today, -STREAK_DAYS), today);
  const doneSets = useDoneSets(today);
  const { gym } = settings.modules;

  // Today opens before Train does: a new split needs its exercises and a rotation its turn first
  useEffect(() => {
    if (!gym) return;
    attempt(() => {
      ensureDayTemplates();
      syncRotation();
    });
  }, [gym, plan.days.length, today]);

  const done = recent.list.filter((w) => w.status === 'done');
  const last = done.findLast((w) => w.day === today);
  const program: Program | null = plan.program
    ? { mode: plan.program.mode, days: plan.days, rotationIndex: plan.rotationIndex }
    : null;

  function session(): Session {
    if (running.workout) return { kind: 'running' };
    if (last) {
      const sets = doneSets.filter((s) => s.workoutId === last.id);
      return {
        kind: 'done',
        id: last.id,
        minutes: Math.max(
          0,
          Math.round(((last.endedAt ?? last.startedAt) - last.startedAt) / 60e3),
        ),
        volumeKg: Math.round(sets.reduce((t, s) => t + volume([s], s.type), 0)),
        // one per exercise, like the finish card
        bests: new Set(sets.filter((s) => s.isPr).map((s) => s.exerciseId)).size,
      };
    }
    if (!program) return { kind: 'noSplit' };
    const planned = planFor(program, settings.trainPlan.overrides, today, today);
    if (planned.kind === 'none') return { kind: 'free' };
    if (planned.kind !== 'day') return { kind: planned.kind };
    const items = plan.days.find((d) => d.id === planned.day.id)?.items ?? [];
    return {
      kind: 'day',
      dayId: planned.day.id,
      name: planned.day.name,
      exercises: items.length,
      minutes: estimateMinutes(items.map((i) => ({ sets: i.targetSets, restSec: i.restSec }))),
      deload: isDeloadWeek(
        plan.program?.startedDay ?? null,
        plan.program?.deloadEveryWeeks ?? null,
        today,
      ),
    };
  }

  const perWeek = plan.program
    ? trainingDaysPerWeek({ name: '', mode: plan.program.mode, days: plan.days })
    : 0;
  return {
    session: session(),
    streak: gymStreak(new Set(done.map((w) => w.day)), today, perWeek),
    loaded: plan.loaded && running.loaded && recent.loaded,
  };
}

function useProtein(today: DayKey) {
  const { entries, loaded } = useDayEntries(today);
  const water = useDayWater(today);
  const { goalsOn, loaded: goalsLoaded } = useGoalsOn();
  const { totals, loaded: totalsLoaded } = useProteinByDay(addDays(today, -STREAK_DAYS), today);
  const streak = useMemo(() => {
    const days = totals.map((t) => t.day);
    const history = proteinHistory(days, totals, (d) => goalsOn(d).proteinGoalG);
    return dsaStreak(new Set(history.filter((h) => h.hit).map((h) => h.day)), today);
  }, [totals, goalsOn, today]);
  const goals = goalsOn(today);
  return {
    grams: sumNutrients(entries).proteinG,
    goalG: goals.proteinGoalG,
    waterMl: water.ml,
    waterGoalMl: goals.waterGoalMl,
    streak,
    loaded: loaded && goalsLoaded && totalsLoaded && water.loaded,
    // just past midnight the query still holds yesterday's entries for a moment
    ofToday: loaded && goalsLoaded && entries.every((e) => e.day === today),
  };
}

function useDsa(today: DayKey, before: number) {
  const { logs, loaded } = useLogs();
  const plan = useDsaPlan(today);
  const { items: revisits, loaded: revisitsLoaded } = useRevisits();
  const s = useMemo(
    () => ({
      solved: before + solvedSplit(logs).total,
      solvedToday: solvedPerDay(logs).get(today) ?? 0,
      streak: dsaStreak(new Set(logs.map((l) => l.day)), today),
    }),
    [logs, before, today],
  );
  const target = dailyAsk(pace({ ...plan, ...s, today, startSolved: before }));
  return {
    ...s,
    target: plan.target,
    left: Math.max(0, target - s.solvedToday),
    reviews: revisits.filter((r) => r.dueDay <= today).length,
    loaded: loaded && plan.loaded && revisitsLoaded,
  };
}

/** Everything the Today board shows, live, from the other features' repos. */
export function useTodayBoard(today: DayKey, now: number, settings: AppSettings) {
  const { modules: on, habitFreezes } = settings;
  const gym = useSession(today, settings);
  const fuel = useProtein(today);
  const dsa = useDsa(today, settings.dsaSolvedBefore);
  const { habits, loaded: habitsLoaded } = useHabits();
  const { tasks, loaded: tasksLoaded } = useTasks();

  const rituals = useMemo(() => {
    // X-times-a-week habits count weeks, so they can't sit beside day streaks
    const daily = habits.filter((h) => !h.archived && h.schedule.kind !== 'times_per_week');
    const due = habitsToday(habits, today);
    return {
      doneCount: due.doneCount,
      total: due.total,
      // the habit of the week stays first
      open: due.rows.filter((h) => !isDone(h, today)),
      // always in the same order, so each keeps its marble when it is done
      marbles: [...due.rows, ...due.done]
        .map((h) => ({ id: h.id, icon: h.icon, tone: h.tone, done: isDone(h, today) }))
        .sort((a, b) => (a.id < b.id ? -1 : 1)),
      any: habits.some((h) => !h.archived),
      streak: Math.max(0, ...daily.map((h) => habitStats(h, today, habitFreezes).current)),
    };
  }, [habits, today, habitFreezes]);
  const due = todayView(tasks, now);

  const streaks: Streak[] = (
    [
      { key: 'gym', days: gym.streak, on: on.gym },
      { key: 'protein', days: fuel.streak, on: on.protein },
      { key: 'dsa', days: dsa.streak, on: on.dsa },
      { key: 'habits', days: rituals.streak, on: on.habits },
    ] as const
  ).filter((s) => s.on);

  const { session } = gym;
  const planned =
    session.kind === 'day'
      ? { day: session.name }
      : session.kind === 'free' || session.kind === 'noSplit'
        ? null
        : session.kind;

  return {
    loaded: gym.loaded && fuel.loaded && dsa.loaded && habitsLoaded && tasksLoaded,
    session,
    fuel,
    dsa,
    rituals,
    ahead: ahead(tasks, now),
    streaks,
    mochi: mochiPose({
      hour: new Date(now).getHours(),
      streak: longestStreak(streaks) ?? null,
      session: on.gym ? planned : null,
      protein: on.protein ? fuel : null,
      dsa: on.dsa ? dsa : null,
      habits: on.habits ? { done: rituals.doneCount, total: rituals.total } : null,
    }),
    next: nextThing({
      session: on.gym ? planned : null,
      proteinLeftG: on.protein ? proteinLeft(fuel.grams, fuel.goalG) : null,
      dsa: on.dsa ? dsa : null,
      due: on.deadlines ? due.overdue.length + due.today.length : null,
      habitsLeft: on.habits ? rituals.total - rituals.doneCount : null,
    }),
  };
}
export type Board = ReturnType<typeof useTodayBoard>;
