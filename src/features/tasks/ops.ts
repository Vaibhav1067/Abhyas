/**
 * Task writes against any synchronous Drizzle db: expo-sqlite in the app (bound in repo.ts),
 * better-sqlite3 in tests. Screens use repo.ts, never this file.
 */
import { and, eq, inArray, isNull } from 'drizzle-orm';

import * as schema from '@/db/schema';
import type { SeedDb } from '@/db/seed/runner';
import {
  type CategoryInput,
  categoryProblem,
  normalizeLink,
  type TaskInput,
  taskProblem,
} from '@/domain/tasks';
import { newId } from '@/utils/ids';

type SyncDb = SeedDb;

const { categories, subtasks, tasks } = schema;

/** Creates (no id) or edits a task; its checklist becomes exactly `v.subtasks`, in that order. */
export function saveTask(d: SyncDb, v: TaskInput, taskId?: string): string {
  const problem = taskProblem(v);
  if (problem) throw new Error(`invalid task: ${problem}`);
  return d.transaction((tx) => {
    const values = {
      title: v.title.trim(),
      notes: v.notes.trim() || null,
      categoryId: v.categoryId,
      dueDay: v.dueDay,
      dueTime: v.dueTime,
      priority: v.priority,
      isDeadline: v.isDeadline,
      link: normalizeLink(v.link) || null,
    };
    const id = taskId ?? newId();
    if (taskId) {
      if (!tx.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId)).get())
        throw new Error('unknown task');
      tx.update(tasks).set(values).where(eq(tasks.id, taskId)).run();
      tx.delete(subtasks).where(eq(subtasks.taskId, taskId)).run();
    } else {
      tx.insert(tasks)
        .values({ id, ...values })
        .run();
    }
    const rows = v.subtasks
      .map((s) => ({ ...s, title: s.title.trim() }))
      .filter((s) => s.title)
      .map((s, sortOrder) => ({
        id: s.id ?? newId(),
        taskId: id,
        title: s.title,
        done: s.done,
        sortOrder,
      }));
    if (rows.length) tx.insert(subtasks).values(rows).run();
    return id;
  });
}

/** Ticks or unticks a task. Ticking twice keeps the first time; Undo passes the original `at`. */
export function setTaskDone(d: SyncDb, id: string, done: boolean, at = Date.now()) {
  d.update(tasks)
    .set({ completedAt: done ? at : null })
    .where(and(eq(tasks.id, id), done ? isNull(tasks.completedAt) : undefined))
    .run();
}

/** Soft delete (Undo puts it back, checklist included). */
export function setTasksDeleted(d: SyncDb, ids: string[], deleted: boolean) {
  if (!ids.length) return;
  d.update(tasks)
    .set({ deletedAt: deleted ? Date.now() : null })
    .where(inArray(tasks.id, ids))
    .run();
}

export function setSubtaskDone(d: SyncDb, id: string, done: boolean) {
  d.update(subtasks).set({ done }).where(eq(subtasks.id, id)).run();
}

/** Creates (no id) or edits a category; new ones go to the end. */
export function saveCategory(d: SyncDb, v: CategoryInput, categoryId?: string): string {
  return d.transaction((tx) => {
    const all = tx.select().from(categories).all();
    if (categoryId && !all.some((c) => c.id === categoryId)) throw new Error('unknown category');
    const problem = categoryProblem(
      v,
      all.filter((c) => !c.archived && c.id !== categoryId),
    );
    if (problem) throw new Error(`invalid category: ${problem}`);

    const values = { name: v.name.trim(), tone: v.tone };
    if (categoryId) {
      tx.update(categories).set(values).where(eq(categories.id, categoryId)).run();
      return categoryId;
    }
    const id = newId();
    const last = all.reduce((m, c) => Math.max(m, c.sortOrder), -1);
    tx.insert(categories)
      .values({ id, ...values, sortOrder: last + 1 })
      .run();
    return id;
  });
}

/** Archiving hides a category from the picker; its tasks keep it. */
export function setCategoryArchived(d: SyncDb, id: string, archived: boolean) {
  d.update(categories).set({ archived }).where(eq(categories.id, id)).run();
}
