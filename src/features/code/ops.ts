/**
 * Code writes against any synchronous Drizzle db: expo-sqlite in the app (bound in repo.ts),
 * better-sqlite3 in tests. Screens use repo.ts, never this file.
 */
import { eq, inArray } from 'drizzle-orm';

import * as schema from '@/db/schema';
import type { SeedDb } from '@/db/seed/runner';
import {
  type LogInput,
  logProblem,
  nextRevisit,
  problemUrl,
  revisitAfterLog,
  slugify,
} from '@/domain/code';
import type { DayKey } from '@/utils/dates';
import { newId } from '@/utils/ids';

type SyncDb = SeedDb;
type Tx = Parameters<Parameters<SyncDb['transaction']>[0]>[0];

const { problems, problemLogs: logs, problemTags, revisitQueue, prepItems } = schema;

/**
 * The problem a new log is for: the picked one, else one with the same number or slug, else new.
 * `matched` = found by what was typed, so the form never showed its difficulty and tags.
 */
function resolveProblem(tx: Tx, v: LogInput): { problemId: string; matched: boolean } {
  if (v.problemId) {
    if (!tx.select({ id: problems.id }).from(problems).where(eq(problems.id, v.problemId)).get())
      throw new Error('unknown problem');
    return { problemId: v.problemId, matched: false };
  }
  const slug = slugify(v.title) || null;
  const existing =
    (v.lcNumber != null
      ? tx.select().from(problems).where(eq(problems.lcNumber, v.lcNumber)).get()
      : undefined) ??
    (slug ? tx.select().from(problems).where(eq(problems.slug, slug)).get() : undefined);
  if (existing) return { problemId: existing.id, matched: true };
  const id = newId();
  tx.insert(problems)
    .values({
      id,
      lcNumber: v.lcNumber,
      title: v.title.trim(),
      slug,
      difficulty: v.difficulty,
      url: slug ? problemUrl(slug) : null,
    })
    .run();
  return { problemId: id, matched: false };
}

/**
 * Creates (no id) or edits a problem log. The problem's difficulty and tags follow the form, except
 * for a problem matched by typing: that one keeps its own and only gains tags. A shaky log (re)starts
 * the problem's revisits.
 */
export function saveLog(d: SyncDb, v: LogInput, logId?: string): string {
  const problem = logProblem(v);
  if (problem) throw new Error(`invalid log: ${problem}`);
  return d.transaction((tx) => {
    const existing = logId ? tx.select().from(logs).where(eq(logs.id, logId)).get() : undefined;
    if (logId && !existing) throw new Error('unknown log');
    // an edit stays on its problem; only a new log picks or creates one
    const { problemId, matched } = existing
      ? { problemId: existing.problemId, matched: false }
      : resolveProblem(tx, v);

    if (!matched) {
      tx.update(problems).set({ difficulty: v.difficulty }).where(eq(problems.id, problemId)).run();
      tx.delete(problemTags).where(eq(problemTags.problemId, problemId)).run();
    }
    const tags = [...new Set(v.tags)];
    if (tags.length)
      tx.insert(problemTags)
        .values(tags.map((tag) => ({ problemId, tag })))
        .onConflictDoNothing()
        .run();

    const values = {
      day: v.day,
      status: v.status,
      language: v.language.trim() || null,
      timeMin: v.timeMin,
      confidence: v.confidence,
      pattern: v.pattern.trim() || null,
      notesMd: v.notesMd.trim() || null,
    };
    const id = existing?.id ?? newId();
    if (existing) tx.update(logs).set(values).where(eq(logs.id, id)).run();
    else
      tx.insert(logs)
        .values({ id, problemId, ...values })
        .run();

    const queued = tx
      .select()
      .from(revisitQueue)
      .where(eq(revisitQueue.problemId, problemId))
      .get();
    const revisit = revisitAfterLog(queued, v, existing);
    if (revisit)
      tx.insert(revisitQueue)
        .values({ problemId, ...revisit })
        .onConflictDoUpdate({ target: revisitQueue.problemId, set: revisit })
        .run();
    return id;
  });
}

/** Soft delete (Undo puts it back). A problem with no live logs drops out of the revisit list. */
export function setLogDeleted(d: SyncDb, ids: string[], deleted: boolean) {
  if (!ids.length) return;
  d.update(logs)
    .set({ deletedAt: deleted ? Date.now() : null })
    .where(inArray(logs.id, ids))
    .run();
}

export type RevisitRow = typeof revisitQueue.$inferSelect;

/**
 * Records a revisit: nailed moves up the 1 → 3 → 7 → 14 → 30 ladder (past 30 it leaves the queue),
 * struggled starts again tomorrow. Returns the row as it was, for Undo.
 */
export function reviewProblem(
  d: SyncDb,
  problemId: string,
  result: 'nailed' | 'struggled',
  today: DayKey,
): RevisitRow {
  return d.transaction((tx) => {
    const row = tx.select().from(revisitQueue).where(eq(revisitQueue.problemId, problemId)).get();
    if (!row) throw new Error('not in the revisit queue');
    const next = nextRevisit(row.intervalDays, result, today);
    if (next) {
      tx.update(revisitQueue)
        .set({ ...next, lastResult: result })
        .where(eq(revisitQueue.id, row.id))
        .run();
    } else {
      tx.delete(revisitQueue).where(eq(revisitQueue.id, row.id)).run();
    }
    return row;
  });
}

/** Puts a revisit row back exactly as it was (Undo of a review). */
export function restoreRevisit(d: SyncDb, row: RevisitRow) {
  d.insert(revisitQueue)
    .values(row)
    .onConflictDoUpdate({
      target: revisitQueue.problemId,
      set: { dueDay: row.dueDay, intervalDays: row.intervalDays, lastResult: row.lastResult },
    })
    .run();
}

// ─── placement prep ──────────────────────────────────────────────────────────────────────────────

export type PrepTrack = (typeof prepItems.$inferSelect)['track'];
export type PrepStatus = (typeof prepItems.$inferSelect)['status'];
export type PrepInput = { section: string; title: string; status: PrepStatus; notes: string };

/** Creates (no id) or edits a checklist item; new items go to the end of their track. */
export function savePrepItem(d: SyncDb, track: PrepTrack, v: PrepInput, id?: string): string {
  const title = v.title.trim();
  const section = v.section.trim();
  if (!title || !section) throw new Error('prep item needs a title and a section');
  const values = { section, title, status: v.status, notes: v.notes.trim() || null };
  if (id) {
    d.update(prepItems).set(values).where(eq(prepItems.id, id)).run();
    return id;
  }
  const last = d
    .select({ o: prepItems.sortOrder })
    .from(prepItems)
    .where(eq(prepItems.track, track))
    .all()
    .reduce((m, r) => Math.max(m, r.o), -1);
  const created = newId();
  d.insert(prepItems)
    .values({ id: created, track, ...values, sortOrder: last + 1 })
    .run();
  return created;
}

export function setPrepStatus(d: SyncDb, id: string, status: PrepStatus) {
  d.update(prepItems).set({ status }).where(eq(prepItems.id, id)).run();
}

/** Nothing references prep items, so they are deleted outright. */
export function deletePrepItem(d: SyncDb, id: string) {
  d.delete(prepItems).where(eq(prepItems.id, id)).run();
}
