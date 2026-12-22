import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'path';

import { db } from '@/db/client';
import * as schema from '@/db/schema';
import { readSettings } from '@/domain/settings';
import { setSetting } from '@/features/settings/ops';
import { cancelNotification, scheduleFocusEnd } from '@/services/notifications';

import {
  finishTimer,
  linkTimer,
  nextTimer,
  pauseTimer,
  resumeTimer,
  settleTimer,
  startTimer,
} from './timer';

jest.mock('@/db/client', () => ({ db: {} }));
jest.mock('@/services/notifications', () => ({
  scheduleFocusEnd: jest.fn(),
  cancelNotification: jest.fn(),
}));

const schedule = jest.mocked(scheduleFocusEnd);
const cancel = jest.mocked(cancelNotification);

const MIN = 60_000;
const T0 = new Date(2026, 11, 22, 10, 0).getTime();
const state = () => readSettings(db.select().from(schema.settings).all()).focusTimer;
const saved = () => db.select().from(schema.focusSessions).all();
/** lets `min` minutes pass, and the notification queue drain */
const pass = (min: number) => jest.advanceTimersByTimeAsync(min * MIN);

let clockStart = T0;
beforeEach(() => {
  // a day apart, so the double-tap guard of one test never swallows the first tap of the next
  clockStart += 24 * 60 * MIN;
  jest.useFakeTimers({ now: clockStart });
  const sqlite = new Database(':memory:');
  const fresh = drizzle(sqlite, { schema });
  migrate(fresh, { migrationsFolder: path.join(__dirname, '../../db/migrations') });
  // the module under test holds this very object, so point it at the new database
  for (const key of Object.keys(db)) delete (db as unknown as Record<string, unknown>)[key];
  Object.setPrototypeOf(db, fresh);
  let n = 0;
  schedule.mockReset().mockImplementation(async () => `n${++n}`);
  cancel.mockReset().mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

it('start schedules the end; skip saves the minutes, cancels and schedules the break', async () => {
  startTimer(null);
  await pass(10);
  expect(schedule).toHaveBeenCalledWith(clockStart + 25 * MIN, 'focus');
  expect(state()?.notificationId).toBe('n1');
  nextTimer();
  await pass(1);
  expect(saved()).toEqual([expect.objectContaining({ minutes: 10 })]);
  expect(cancel).toHaveBeenCalledWith('n1');
  expect(schedule).toHaveBeenLastCalledWith(clockStart + 15 * MIN, 'short_break');
  expect(state()).toMatchObject({ phase: 'short_break', notificationId: 'n2' });
});

it('a double tap acts once', async () => {
  startTimer(null);
  pauseTimer(); // the start button became Pause under the finger
  expect(state()?.pausedAt).toBeNull();
  await pass(5);
  nextTimer();
  nextTimer();
  expect(state()?.phase).toBe('short_break');
  expect(saved()).toHaveLength(1);
});

it('pause cancels the notification and resume schedules the later end', async () => {
  startTimer(null);
  await pass(10);
  pauseTimer();
  await pass(30);
  expect(cancel).toHaveBeenCalledWith('n1');
  expect(state()?.notificationId).toBeNull();
  expect(schedule).toHaveBeenCalledTimes(1);
  resumeTimer();
  await pass(1);
  expect(schedule).toHaveBeenLastCalledWith(clockStart + 55 * MIN, 'focus');
  expect(state()?.notificationId).toBe('n2');
});

it('drops a notification that arrives after the timer was paused or finished', async () => {
  let answer: (id: string) => void = () => {};
  schedule.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
  startTimer(null);
  await pass(1);
  pauseTimer();
  answer('late');
  await pass(1);
  expect(cancel).toHaveBeenCalledWith('late');
  expect(state()?.notificationId).toBeNull();
  finishTimer();
  expect(state()).toBeNull();
});

it('keeps a link changed while the notification was being scheduled', async () => {
  let answer: (id: string) => void = () => {};
  schedule.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  startTimer(null);
  await pass(1);
  linkTimer({ kind: 'task', id: 't' });
  answer('n1');
  await pass(1);
  expect(state()).toMatchObject({ link: { id: 't' }, notificationId: 'n1' });
  expect(schedule).toHaveBeenCalledTimes(1);
});

it('saves a phase that ended while the app was dead, once, and waits', async () => {
  startTimer(null);
  await pass(600);
  settleTimer();
  settleTimer();
  expect(saved()).toEqual([
    expect.objectContaining({ minutes: 25, endedAt: clockStart + 25 * MIN }),
  ]);
  expect(state()?.phase).toBe('focus');
  await pass(0);
  expect(cancel).toHaveBeenCalledWith('n1'); // a late alarm must not repeat it
  nextTimer();
  expect(saved()).toHaveLength(1);
  expect(state()).toMatchObject({ phase: 'short_break', rounds: 1 });
});

it('a link picked after the phase ran out goes to the saved session', async () => {
  db.insert(schema.tasks).values({ id: 't', title: 'Revise' }).run();
  startTimer(null);
  await pass(26);
  settleTimer();
  expect(saved()[0].taskId).toBeNull();
  linkTimer({ kind: 'task', id: 't' });
  expect(saved()).toEqual([expect.objectContaining({ taskId: 't', minutes: 25 })]);
});

it('settling leaves a running phase alone, and finishing under a minute saves nothing', async () => {
  settleTimer();
  startTimer(null);
  await pass(0.5);
  settleTimer();
  finishTimer();
  expect(saved()).toHaveLength(0);
  expect(state()).toBeNull();
});

it('starts with the stored config and ignores a second start', async () => {
  setSetting(db, 'focusConfig', { focusMin: 50, shortBreakMin: 5, longBreakMin: 15, longEvery: 4 });
  startTimer(null);
  const id = state()?.id;
  await pass(1);
  startTimer(null);
  expect(state()).toMatchObject({ id, lengthMin: 50 });
});
