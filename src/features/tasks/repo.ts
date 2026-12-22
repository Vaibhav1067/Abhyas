/** The only door from task screens to the DB: live hooks + writes bound to the app db. */
import { asc, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { db } from '@/db/client';
import * as schema from '@/db/schema';
import type { CategoryInput, TaskInput } from '@/domain/tasks';

import * as ops from './ops';

const { categories, subtasks, tasks } = schema;

export type CategoryRow = typeof categories.$inferSelect;
export type SubtaskRow = typeof subtasks.$inferSelect;
export type TaskRow = typeof tasks.$inferSelect & {
  category: CategoryRow | null;
  subtasks: SubtaskRow[];
};

/** Every category in order, archived ones included (their tasks still show them). */
export function useCategories(): { categories: CategoryRow[]; loaded: boolean } {
  const { data, updatedAt } = useLiveQuery(
    db.select().from(categories).orderBy(asc(categories.sortOrder)),
  );
  return { categories: data ?? [], loaded: updatedAt !== undefined };
}

/**
 * Every live task, open and done, with its category and checklist; the views in domain/tasks sort
 * and split it. Live queries only re-run when their FROM table changes, so each table is its own.
 */
export function useTasks(): { tasks: TaskRow[]; loaded: boolean } {
  const live = useLiveQuery(db.select().from(tasks).where(isNull(tasks.deletedAt)));
  const subs = useLiveQuery(db.select().from(subtasks).orderBy(asc(subtasks.sortOrder)));
  const cats = useLiveQuery(db.select().from(categories));
  const rows = useMemo(() => {
    const byTask = new Map<string, SubtaskRow[]>();
    for (const s of subs.data ?? []) {
      const list = byTask.get(s.taskId);
      if (list) list.push(s);
      else byTask.set(s.taskId, [s]);
    }
    const byId = new Map((cats.data ?? []).map((c) => [c.id, c]));
    return (live.data ?? []).map((t) => ({
      ...t,
      category: (t.categoryId && byId.get(t.categoryId)) || null,
      subtasks: byTask.get(t.id) ?? [],
    }));
  }, [live.data, subs.data, cats.data]);
  return {
    tasks: rows,
    loaded: [live, subs, cats].every((q) => q.updatedAt !== undefined),
  };
}

export function useTask(id: string | undefined): { task: TaskRow | undefined; loaded: boolean } {
  const { tasks: all, loaded } = useTasks();
  return { task: id ? all.find((t) => t.id === id) : undefined, loaded };
}

export const saveTask = (v: TaskInput, id?: string) => ops.saveTask(db, v, id);
export const setTaskDone = (id: string, done: boolean, at?: number) =>
  ops.setTaskDone(db, id, done, at);
export const setTasksDeleted = (ids: string[], deleted: boolean) =>
  ops.setTasksDeleted(db, ids, deleted);
export const setSubtaskDone = (id: string, done: boolean) => ops.setSubtaskDone(db, id, done);
export const saveCategory = (v: CategoryInput, id?: string) => ops.saveCategory(db, v, id);
export const setCategoryArchived = (id: string, archived: boolean) =>
  ops.setCategoryArchived(db, id, archived);
