/**
 * Focus writes against any synchronous Drizzle db: expo-sqlite in the app (bound in repo.ts),
 * better-sqlite3 in tests. Screens use repo.ts, never this file.
 */
import { eq } from 'drizzle-orm';

import * as schema from '@/db/schema';
import type { SeedDb } from '@/db/seed/runner';
import type { FinishedSession, FocusLink } from '@/domain/focus';

const { focusSessions: sessions, tasks, problems } = schema;

/** The link's columns; a task or problem that has gone meanwhile is dropped, never an error. */
function linkColumns(d: Pick<SeedDb, 'select'>, link: FocusLink | null) {
  const task =
    link?.kind === 'task'
      ? d.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, link.id)).get()
      : undefined;
  const problem =
    link?.kind === 'problem'
      ? d.select({ id: problems.id }).from(problems).where(eq(problems.id, link.id)).get()
      : undefined;
  return { taskId: task?.id ?? null, problemId: problem?.id ?? null };
}

/**
 * Saves a finished session under its phase's id. Saving it again (the app reopened after the phase
 * ended) does nothing, even if the user has deleted it since.
 */
export function saveSession(d: SeedDb, { link, ...values }: FinishedSession) {
  d.transaction((tx) => {
    tx.insert(sessions)
      .values({ ...values, ...linkColumns(tx, link) })
      .onConflictDoNothing()
      .run();
  });
}

/** Points an already saved session at another task or problem; does nothing if it isn't saved. */
export function linkSession(d: SeedDb, id: string, link: FocusLink | null) {
  d.update(sessions).set(linkColumns(d, link)).where(eq(sessions.id, id)).run();
}

/** Soft delete; Undo puts it back. */
export function setSessionDeleted(d: SeedDb, id: string, deleted: boolean) {
  d.update(sessions)
    .set({ deletedAt: deleted ? Date.now() : null })
    .where(eq(sessions.id, id))
    .run();
}
