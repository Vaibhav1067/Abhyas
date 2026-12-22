import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import * as schema from '@/db/schema';
import {
  finishedSession,
  type FinishedSession,
  focusConfigDefaults,
  type FocusLink,
  startFocus,
} from '@/domain/focus';

import { saveSession, setSessionDeleted } from './ops';

function freshDb() {
  const sqlite = new Database(':memory:');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../../db/migrations') });
  sqlite.pragma('foreign_keys = ON');
  db.insert(schema.tasks).values({ id: 't', title: 'Essay' }).run();
  db.insert(schema.problems).values({ id: 'p', title: 'Two Sum', difficulty: 'easy' }).run();
  return db;
}
const rows = (db: ReturnType<typeof freshDb>) => db.select().from(schema.focusSessions).all();

const T0 = new Date(2026, 11, 22, 23, 50).getTime();
function session(link: FocusLink | null = null, reopenedMin = 25): FinishedSession {
  const s = finishedSession(startFocus(focusConfigDefaults, T0, 'a', link), T0 + reopenedMin * 6e4);
  if (!s) throw new Error('no session');
  return s;
}

describe('saveSession', () => {
  it('saves once, however often the app reopens after the phase ended', () => {
    const db = freshDb();
    saveSession(db, session());
    saveSession(db, session(null, 900));
    expect(rows(db)).toEqual([
      expect.objectContaining({
        id: 'a',
        day: '2026-12-22',
        startedAt: T0,
        endedAt: T0 + 25 * 6e4,
        minutes: 25,
        taskId: null,
        problemId: null,
        deletedAt: null,
      }),
    ]);
  });

  it.each([
    ['task', 't', { taskId: 't', problemId: null }],
    ['problem', 'p', { taskId: null, problemId: 'p' }],
    ['task', 'gone', { taskId: null, problemId: null, minutes: 25 }],
  ] as const)('links a %s (%s), or keeps the minutes without it', (kind, id, expected) => {
    const db = freshDb();
    saveSession(db, session({ kind, id }));
    expect(rows(db)).toEqual([expect.objectContaining(expected)]);
  });
});

it('deletes softly, stays deleted when saved again, and comes back on undo', () => {
  const db = freshDb();
  saveSession(db, session());
  setSessionDeleted(db, 'a', true);
  saveSession(db, session());
  expect(rows(db)).toHaveLength(1);
  expect(rows(db)[0].deletedAt).not.toBeNull();
  setSessionDeleted(db, 'a', false);
  expect(rows(db)[0].deletedAt).toBeNull();
});
