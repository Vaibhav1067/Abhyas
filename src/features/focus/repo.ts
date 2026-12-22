/**
 * The only door from Focus screens to the DB: live hooks + writes bound to the app db.
 * The running timer lives in timer.ts, which also saves the sessions.
 */
import { and, between, desc, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import * as schema from '@/db/schema';
import { focusMinutesByDay } from '@/domain/focus';
import type { DayKey } from '@/utils/dates';

import * as ops from './ops';

const { focusSessions: sessions, tasks, problems } = schema;

export type SessionRow = typeof sessions.$inferSelect & {
  taskTitle: string | null;
  problemTitle: string | null;
  problemNumber: number | null;
};

/** Every saved session, newest first, with what it was linked to. */
export function useFocusSessions(): { sessions: SessionRow[]; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(
    db
      .select({
        s: sessions,
        taskTitle: tasks.title,
        problemTitle: problems.title,
        problemNumber: problems.lcNumber,
      })
      .from(sessions)
      .leftJoin(tasks, eq(sessions.taskId, tasks.id))
      .leftJoin(problems, eq(sessions.problemId, problems.id))
      .where(isNull(sessions.deletedAt))
      .orderBy(desc(sessions.startedAt)),
  );
  const rows = useMemo(() => (data ?? []).map(({ s, ...linked }) => ({ ...s, ...linked })), [data]);
  return { sessions: rows, loaded: updatedAt !== undefined };
}

/** Focused minutes per day from `from` to `to` (inclusive); feed it to `focusWeek` for a week. */
export function useFocusMinutes(
  from: DayKey,
  to: DayKey,
): { byDay: Map<DayKey, number>; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(
    db
      .select({ day: sessions.day, minutes: sessions.minutes })
      .from(sessions)
      .where(and(isNull(sessions.deletedAt), between(sessions.day, from, to))),
    [from, to],
  );
  const byDay = useMemo(() => focusMinutesByDay(data ?? []), [data]);
  return { byDay, loaded: updatedAt !== undefined };
}

export const setSessionDeleted = (id: string, deleted: boolean) =>
  ops.setSessionDeleted(db, id, deleted);
