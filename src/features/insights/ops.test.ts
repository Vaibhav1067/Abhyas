import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import * as schema from '@/db/schema';

import { saveReview } from './ops';

function freshDb() {
  const db = drizzle(new Database(':memory:'), { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../../db/migrations') });
  return db;
}
const rows = (db: ReturnType<typeof freshDb>) => db.select().from(schema.weeklyReviews).all();

const WEEK = '2026-12-21';
const text = { wentWell: ' Trained four times ', gotInWay: '', changeNext: '' };

describe('saveReview', () => {
  it('keeps one review per week and updates it in place', () => {
    const db = freshDb();
    saveReview(db, WEEK, text, { workouts: 4 });
    const [first] = rows(db);
    saveReview(db, WEEK, { ...text, gotInWay: 'Exams' }, { workouts: 5 });
    saveReview(db, '2026-12-14', text, {});
    expect(rows(db)).toHaveLength(2);
    expect(rows(db).find((r) => r.weekStartDay === WEEK)).toMatchObject({
      id: first.id,
      createdAt: first.createdAt,
      wentWell: 'Trained four times',
      gotInWay: 'Exams',
      changeNext: null,
      metricsSnapshot: { workouts: 5 },
    });
  });

  it('keeps the old snapshot while the numbers are not in yet', () => {
    const db = freshDb();
    saveReview(db, WEEK, text, { workouts: 4 });
    saveReview(db, WEEK, { ...text, wentWell: 'Slept' }, null);
    expect(rows(db)[0]).toMatchObject({ wentWell: 'Slept', metricsSnapshot: { workouts: 4 } });
  });

  it('stores nothing for blank answers, and removes a review that was emptied', () => {
    const db = freshDb();
    const blank = { wentWell: ' ', gotInWay: '', changeNext: '\n' };
    saveReview(db, WEEK, blank, { workouts: 4 });
    expect(rows(db)).toHaveLength(0);
    saveReview(db, WEEK, text, { workouts: 4 });
    saveReview(db, WEEK, blank, { workouts: 4 });
    expect(rows(db)).toHaveLength(0);
  });
});
