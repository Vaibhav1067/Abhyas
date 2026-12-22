import Database from 'better-sqlite3';
import { asc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import * as schema from '@/db/schema';
import { categorySeeds } from '@/db/seed/categories';
import { runSeeds } from '@/db/seed/runner';
import { CATEGORY_TONES, EXAM_CATEGORY_ID, type TaskInput } from '@/domain/tasks';

import {
  saveCategory,
  saveTask,
  setCategoryArchived,
  setSubtaskDone,
  setTaskDone,
  setTasksDeleted,
} from './ops';

function freshDb() {
  const sqlite = new Database(':memory:');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../../db/migrations') });
  sqlite.pragma('foreign_keys = ON');
  runSeeds(db);
  return db;
}
type Db = ReturnType<typeof freshDb>;

const input = (p: Partial<TaskInput> = {}): TaskInput => ({
  title: 'DBMS assignment',
  notes: '',
  categoryId: 'seed-category-academics',
  dueDay: '2026-12-24',
  dueTime: '17:00',
  priority: 'high',
  isDeadline: true,
  link: '',
  subtasks: [],
  ...p,
});
const taskOf = (db: Db, id: string) =>
  db.select().from(schema.tasks).where(eq(schema.tasks.id, id)).get();
const subsOf = (db: Db, id: string) =>
  db
    .select()
    .from(schema.subtasks)
    .where(eq(schema.subtasks.taskId, id))
    .orderBy(asc(schema.subtasks.sortOrder))
    .all();
const categoryOf = (db: Db, id: string) =>
  db.select().from(schema.categories).where(eq(schema.categories.id, id)).get();

it('the seeds have the exam category and only known tones', () => {
  expect(categorySeeds.map((c) => c.id)).toContain(EXAM_CATEGORY_ID);
  for (const c of categorySeeds) expect(CATEGORY_TONES).toContain(c.tone);
});

describe('saveTask', () => {
  it('creates a task with its checklist, trimmed and without blanks', () => {
    const db = freshDb();
    const id = saveTask(
      db,
      input({
        title: ' ER diagram ',
        link: ' https://a.in ',
        subtasks: [
          { title: ' draw ', done: false },
          { title: '  ', done: false },
          { title: 'submit', done: true },
        ],
      }),
    );
    expect(taskOf(db, id)).toMatchObject({
      title: 'ER diagram',
      notes: null,
      link: 'https://a.in',
      dueTime: '17:00',
      isDeadline: true,
      completedAt: null,
    });
    expect(subsOf(db, id).map((s) => [s.title, s.done, s.sortOrder])).toEqual([
      ['draw', false, 0],
      ['submit', true, 1],
    ]);
  });

  it('edits: reorders, removes and adds subtasks, keeping ids and completion', () => {
    const db = freshDb();
    const id = saveTask(
      db,
      input({ subtasks: ['a', 'b', 'c'].map((title) => ({ title, done: false })) }),
    );
    const other = saveTask(db, input({ subtasks: [{ title: 'other', done: false }] }));
    setTaskDone(db, id, true);
    const [a, , c] = subsOf(db, id);
    saveTask(
      db,
      input({ title: 'New', subtasks: [{ ...c, done: true }, a, { title: 'd', done: false }] }),
      id,
    );
    const after = subsOf(db, id);
    expect(after.map((s) => s.title)).toEqual(['c', 'a', 'd']);
    expect(after.slice(0, 2).map((s) => s.id)).toEqual([c.id, a.id]);
    expect(after[0].done).toBe(true);
    expect(taskOf(db, id)?.completedAt).not.toBeNull();
    expect(subsOf(db, other)).toHaveLength(1);
  });

  it('writes nothing when any part fails', () => {
    const db = freshDb();
    expect(() => saveTask(db, input({ title: '' }))).toThrow('title');
    expect(() => saveTask(db, input(), 'nope')).toThrow('unknown task');
    const id = saveTask(db, input({ subtasks: [{ id: 's1', title: 'a', done: false }] }));
    const clash = { id: 's1', title: 'stolen', done: false };
    expect(() => saveTask(db, input({ subtasks: [clash] }))).toThrow();
    expect(() => saveTask(db, input({ title: 'x', subtasks: [clash, clash] }), id)).toThrow();
    expect(db.select().from(schema.tasks).all()).toHaveLength(1);
    expect(taskOf(db, id)?.title).toBe('DBMS assignment');
    expect(subsOf(db, id).map((s) => s.title)).toEqual(['a']);
  });
});

describe('ticking and deleting', () => {
  it('completes once, and uncompletes', () => {
    const db = freshDb();
    const id = saveTask(db, input());
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1000);
    setTaskDone(db, id, true);
    clock.mockReturnValue(2000);
    setTaskDone(db, id, true);
    clock.mockRestore();
    expect(taskOf(db, id)?.completedAt).toBe(1000);
    setTaskDone(db, id, false);
    expect(taskOf(db, id)?.completedAt).toBeNull();
    setTaskDone(db, id, true, 1000); // Undo of the untick
    expect(taskOf(db, id)?.completedAt).toBe(1000);
  });

  it('ticks a subtask, and undoes a delete with the checklist intact', () => {
    const db = freshDb();
    const id = saveTask(db, input({ subtasks: [{ title: 'a', done: false }] }));
    setSubtaskDone(db, subsOf(db, id)[0].id, true);
    setTasksDeleted(db, [id], true);
    expect(taskOf(db, id)?.deletedAt).not.toBeNull();
    setTasksDeleted(db, [id], false);
    expect(taskOf(db, id)?.deletedAt).toBeNull();
    expect(subsOf(db, id)[0].done).toBe(true);
    setTasksDeleted(db, [], true);
    expect(taskOf(db, id)?.deletedAt).toBeNull();
  });
});

describe('categories', () => {
  it('adds at the end, edits in place and refuses a name in use', () => {
    const db = freshDb();
    const id = saveCategory(db, { name: ' Club ', tone: 'water' });
    expect(categoryOf(db, id)).toMatchObject({
      name: 'Club',
      tone: 'water',
      sortOrder: categorySeeds.length,
    });
    saveCategory(db, { name: 'club', tone: 'dsa' }, id); // its own name is not a clash
    expect(categoryOf(db, id)).toMatchObject({ name: 'club', tone: 'dsa' });
    expect(() => saveCategory(db, { name: 'CLUB', tone: 'dsa' })).toThrow('duplicate');
    expect(() => saveCategory(db, { name: 'x', tone: 'dsa' }, 'nope')).toThrow('unknown category');
  });

  it('archives without touching its tasks, and frees the name', () => {
    const db = freshDb();
    const id = saveTask(db, input());
    setCategoryArchived(db, 'seed-category-academics', true);
    expect(taskOf(db, id)?.categoryId).toBe('seed-category-academics');
    expect(() => saveCategory(db, { name: 'Academics', tone: 'dsa' })).not.toThrow();
  });
});
