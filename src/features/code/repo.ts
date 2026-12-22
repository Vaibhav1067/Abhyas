/** The only door from Code screens to the DB: live hooks + writes bound to the app db. */
import { asc, desc, eq, isNull, min } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import * as schema from '@/db/schema';
import { BLIND_75_SHEET_ID } from '@/db/seed/problems';
import { goalDefaults } from '@/domain/goals';
import type { LogInput, LogLite } from '@/domain/code';
import type { DayKey } from '@/utils/dates';

import * as ops from './ops';

const { problems, problemLogs: logs, problemTags, revisitQueue, prepItems, sheetItems } = schema;

export type ProblemRow = typeof problems.$inferSelect;
export type LogRow = typeof logs.$inferSelect &
  LogLite & { title: string; lcNumber: number | null; slug: string | null; url: string | null };

/** Every live log with its problem, newest first. One query feeds every Code number. */
export function useLogs(): { logs: LogRow[]; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(
    db
      .select({ log: logs, p: problems })
      .from(logs)
      .innerJoin(problems, eq(logs.problemId, problems.id))
      .where(isNull(logs.deletedAt))
      .orderBy(desc(logs.day), desc(logs.createdAt)),
  );
  const rows = useMemo(
    () =>
      (data ?? []).map(({ log, p }) => ({
        ...log,
        difficulty: p.difficulty,
        title: p.title,
        lcNumber: p.lcNumber,
        slug: p.slug,
        url: p.url,
      })),
    [data],
  );
  return { logs: rows, loaded: updatedAt !== undefined };
}

export function useLog(id: string | undefined): LogRow | undefined {
  const { logs: all } = useLogs();
  return id ? all.find((l) => l.id === id) : undefined;
}

/** All problems (bundled + logged), for autocomplete. Small: searched in memory. */
export function useProblems(): ProblemRow[] {
  const { data } = useLiveQuery(db.select().from(problems).orderBy(asc(problems.lcNumber)));
  return data ?? [];
}

/** Tags of every problem. */
export function useTags(): { tags: Map<string, string[]>; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(db.select().from(problemTags));
  const tags = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const t of data ?? []) out.set(t.problemId, [...(out.get(t.problemId) ?? []), t.tag]);
    return out;
  }, [data]);
  return { tags, loaded: updatedAt !== undefined };
}

export type RevisitItem = typeof revisitQueue.$inferSelect & {
  title: string;
  lcNumber: number | null;
  difficulty: ProblemRow['difficulty'];
  url: string | null;
};

/**
 * The revisit queue by due day, only problems that still have a live log (deleted ones drop out).
 * Live queries only re-run when their FROM table changes, so the log filter is its own query.
 */
export function useRevisits(): { items: RevisitItem[]; loaded: boolean } {
  const queue = useLiveQuery(
    db
      .select({ r: revisitQueue, p: problems })
      .from(revisitQueue)
      .innerJoin(problems, eq(revisitQueue.problemId, problems.id))
      .orderBy(asc(revisitQueue.dueDay)),
  );
  const live = useLiveQuery(
    db.selectDistinct({ id: logs.problemId }).from(logs).where(isNull(logs.deletedAt)),
  );
  const items = useMemo(() => {
    const logged = new Set((live.data ?? []).map((l) => l.id));
    return (queue.data ?? [])
      .filter(({ r }) => logged.has(r.problemId))
      .map(({ r, p }) => ({
        ...r,
        title: p.title,
        lcNumber: p.lcNumber,
        difficulty: p.difficulty,
        url: p.url,
      }));
  }, [queue.data, live.data]);
  return { items, loaded: queue.updatedAt !== undefined && live.updatedAt !== undefined };
}

/**
 * The DSA plan: target and date from the profile, and its start = the first day the app
 * snapshotted goals (onboarding), so the linear plan doesn't move as days pass.
 */
export function useDsaPlan(today: DayKey): {
  target: number;
  targetDay: DayKey;
  startDay: DayKey;
  loaded: boolean;
} {
  const profile = useLiveQuery(
    db
      .select({ target: schema.profile.dsaTarget, date: schema.profile.dsaTargetDate })
      .from(schema.profile),
  );
  const first = useLiveQuery(
    db.select({ day: min(schema.dailyTargets.day) }).from(schema.dailyTargets),
  );
  const p = profile.data?.[0];
  const startDay = first.data?.[0]?.day ?? today;
  return {
    target: p?.target ?? goalDefaults.dsaTarget,
    targetDay: p?.date ?? goalDefaults.dsaTargetDate,
    startDay: startDay < today ? startDay : today,
    loaded: profile.updatedAt !== undefined && first.updatedAt !== undefined,
  };
}

export type PrepRow = typeof prepItems.$inferSelect;

export function usePrepItems(): { items: PrepRow[]; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(
    db.select().from(prepItems).orderBy(asc(prepItems.sortOrder)),
  );
  return { items: data ?? [], loaded: updatedAt !== undefined };
}

export type SheetRow = typeof sheetItems.$inferSelect & {
  title: string;
  lcNumber: number | null;
  difficulty: ProblemRow['difficulty'];
};

/** The bundled curated sheet (Blind 75) with its problems, in list order. */
export function useSheet(): { items: SheetRow[]; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(
    db
      .select({ s: sheetItems, p: problems })
      .from(sheetItems)
      .innerJoin(problems, eq(sheetItems.problemId, problems.id))
      .where(eq(sheetItems.sheetId, BLIND_75_SHEET_ID))
      .orderBy(asc(sheetItems.sortOrder)),
  );
  const items = useMemo(
    () =>
      (data ?? []).map(({ s, p }) => ({
        ...s,
        title: p.title,
        lcNumber: p.lcNumber,
        difficulty: p.difficulty,
      })),
    [data],
  );
  return { items, loaded: updatedAt !== undefined };
}

export const saveLog = (v: LogInput, id?: string) => ops.saveLog(db, v, id);
export const setLogDeleted = (ids: string[], deleted: boolean) =>
  ops.setLogDeleted(db, ids, deleted);
export const reviewProblem = (problemId: string, result: 'nailed' | 'struggled', today: DayKey) =>
  ops.reviewProblem(db, problemId, result, today);
export const restoreRevisit = (row: ops.RevisitRow) => ops.restoreRevisit(db, row);
export const savePrepItem = (track: ops.PrepTrack, v: ops.PrepInput, id?: string) =>
  ops.savePrepItem(db, track, v, id);
export const setPrepStatus = (id: string, status: ops.PrepStatus) =>
  ops.setPrepStatus(db, id, status);
export const deletePrepItem = (id: string) => ops.deletePrepItem(db, id);
