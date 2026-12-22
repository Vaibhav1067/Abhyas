/**
 * Weekly review writes against any synchronous Drizzle db: expo-sqlite in the app (bound in
 * repo.ts), better-sqlite3 in tests. Screens use repo.ts, never this file.
 */
import { eq } from 'drizzle-orm';

import { weeklyReviews } from '@/db/schema';
import type { SeedDb } from '@/db/seed/runner';
import type { DayKey } from '@/utils/dates';

export type ReviewText = { wentWell: string; gotInWay: string; changeNext: string };

/**
 * One review per week (`week` = its Monday): written again it is updated in place. Emptying all
 * three answers removes it. `metrics` null (numbers still loading) keeps the snapshot already there.
 */
export function saveReview(
  d: SeedDb,
  week: DayKey,
  text: ReviewText,
  metrics: Record<string, number> | null,
) {
  const values = {
    wentWell: text.wentWell.trim() || null,
    gotInWay: text.gotInWay.trim() || null,
    changeNext: text.changeNext.trim() || null,
    ...(metrics && { metricsSnapshot: metrics }),
  };
  if (!values.wentWell && !values.gotInWay && !values.changeNext) {
    d.delete(weeklyReviews).where(eq(weeklyReviews.weekStartDay, week)).run();
    return;
  }
  d.insert(weeklyReviews)
    .values({ weekStartDay: week, ...values })
    .onConflictDoUpdate({
      target: weeklyReviews.weekStartDay,
      set: { ...values, updatedAt: Date.now() },
    })
    .run();
}
