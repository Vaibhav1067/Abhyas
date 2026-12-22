/** The reminders' only door to the DB, bound to the app db. */
import { addDatabaseChangeListener } from 'expo-sqlite';

import { db } from '@/db/client';

import * as ops from './ops';

export const readReminderData = (now: number) => ops.readReminderData(db, now);

/** Calls `fn` on every write that could change a reminder. */
export const onReminderDataChange = (fn: () => void) =>
  addDatabaseChangeListener((e) => {
    if (ops.REMINDER_TABLES.has(e.tableName)) fn();
  });
