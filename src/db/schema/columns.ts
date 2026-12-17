import { integer, text } from 'drizzle-orm/sqlite-core';

import { newId } from '../../utils/ids';

/** Text UUID primary key, generated app-side. */
export const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => newId());

/** created_at / updated_at in epoch ms; updated_at bumps on every Drizzle update. */
export const timestamps = {
  createdAt: integer('created_at')
    .notNull()
    .$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at')
    .notNull()
    .$defaultFn(() => Date.now())
    .$onUpdateFn(() => Date.now()),
};

/** Soft delete for rows the UI can Undo; queries filter `deleted_at IS NULL`. */
export const deletedAt = () => integer('deleted_at');

/** For rows referenced by history (exercises, foods, habits…): hide instead of delete. */
export const archived = () => integer('archived', { mode: 'boolean' }).notNull().default(false);

/** Local `YYYY-MM-DD` day key (see utils/dates). */
export const day = (name = 'day') => text(name).notNull();

/** `order` is an SQL keyword, so every manual ordering column is `sort_order`. */
export const sortOrder = () => integer('sort_order').notNull().default(0);
