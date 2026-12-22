import { useMemo } from 'react';

import {
  type DayScore,
  dayScore,
  dsaAmount,
  EMPTY_SCORE,
  habitsAmount,
  tasksAmount,
  workoutAmount,
} from '@/domain/dayscore';
import { wholeGrams } from '@/domain/fuel';
import { useDsaPlan } from '@/features/code/repo';
import { useProteinByDay } from '@/features/fuel/repo';
import { useSettings } from '@/features/settings/repo';
import { useActivePlan, useWorkoutsBetween } from '@/features/train/repo';
import type { DayKey } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { useHabitsBetween, useSolvedPerDay, useTargets, useTasksDueOn } from './repo';

/**
 * The Day Score of `day` with its parts, live. `score` is null while loading, on a day before the
 * app was set up or in the future, and when nothing applied to the day.
 */
export function useDayScore(day: DayKey): DayScore {
  const today = useToday();
  const { settings, loaded: settingsLoaded } = useSettings();
  const targets = useTargets();
  const protein = useProteinByDay(day, day);
  const workouts = useWorkoutsBetween(day, day);
  const plan = useActivePlan();
  const solved = useSolvedPerDay();
  const { targetDay, loaded: dsaLoaded } = useDsaPlan(today);
  const habits = useHabitsBetween(day, day);
  const tasks = useTasksDueOn(day);

  const loaded =
    settingsLoaded &&
    dsaLoaded &&
    [targets, protein, workouts, plan, solved, habits, tasks].every((q) => q.loaded);
  const { modules, scoreWeights, dsaSolvedBefore, trainPlan } = settings;

  return useMemo(() => {
    if (!loaded || day > today || !targets.firstDay || day < targets.firstDay) return EMPTY_SCORE;
    const goals = targets.on(day);
    return dayScore(
      {
        protein: modules.protein
          ? {
              done: wholeGrams(protein.totals.find((t) => t.day === day)?.proteinG ?? 0),
              of: goals.proteinGoalG,
            }
          : null,
        workout: modules.gym
          ? workoutAmount({
              day,
              today,
              done: workouts.list.some((w) => w.day === day && w.status === 'done'),
              program: plan.program && {
                mode: plan.program.mode,
                startedDay: plan.program.startedDay,
                days: plan.days,
                rotationIndex: plan.rotationIndex,
              },
              overrides: trainPlan.overrides,
            })
          : null,
        dsa: modules.dsa
          ? dsaAmount({
              day,
              solvedPerDay: solved.perDay,
              solvedBefore: dsaSolvedBefore,
              target: goals.dsaTarget,
              targetDay,
            })
          : null,
        habits: modules.habits ? habitsAmount(habits.habits, day, today) : null,
        tasks: modules.deadlines ? tasksAmount(tasks.tasks, day) : null,
      },
      scoreWeights,
      modules,
    );
  }, [
    loaded,
    day,
    today,
    targets,
    modules,
    scoreWeights,
    dsaSolvedBefore,
    trainPlan,
    protein.totals,
    workouts.list,
    plan.program,
    plan.days,
    plan.rotationIndex,
    solved.perDay,
    targetDay,
    habits.habits,
    tasks.tasks,
  ]);
}
