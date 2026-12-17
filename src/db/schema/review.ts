import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { id, timestamps } from './columns';

export const weeklyReviews = sqliteTable('weekly_reviews', {
  id: id(),
  /** Monday of the reviewed week; unique, so it is indexed and a week has one review. */
  weekStartDay: text('week_start_day').notNull().unique(),
  wentWell: text('went_well'),
  gotInWay: text('got_in_way'),
  changeNext: text('change_next'),
  metricsSnapshot: text('metrics_snapshot', { mode: 'json' }).$type<Record<string, number>>(),
  ...timestamps,
});
