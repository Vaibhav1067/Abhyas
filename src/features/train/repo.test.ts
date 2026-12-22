import { act, renderHook, waitFor } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';

import { db as appDb } from '@/db/client';
import * as schema from '@/db/schema';

import { useDoneSets } from './repo';

// The real useLiveQuery on a real SQLite. Only expo's change event is stood in for: `mockChanged`
// says which table was written, like the native listener does.
const mockListeners = new Set<(e: { tableName: string }) => void>();
const mockChanged = (tableName: string) => mockListeners.forEach((l) => l({ tableName }));
jest.mock('expo-sqlite', () => ({
  addDatabaseChangeListener: (l: (e: { tableName: string }) => void) => {
    mockListeners.add(l);
    return { remove: () => mockListeners.delete(l) };
  },
}));
jest.mock('@/db/client', () => {
  const Database = jest.requireActual('better-sqlite3');
  const { drizzle } = jest.requireActual('drizzle-orm/better-sqlite3');
  const { migrate } = jest.requireActual('drizzle-orm/better-sqlite3/migrator');
  const db = drizzle(new Database(':memory:'));
  migrate(db, { migrationsFolder: 'src/db/migrations' });
  return { db };
});

const DAY = '2026-12-22';

it('useDoneSets sees a workout finished, then deleted, though no set was written', async () => {
  const { exercises, workouts, workoutExercises, sets } = schema;
  appDb
    .insert(exercises)
    .values({
      id: 'e',
      name: 'Bench',
      primaryMuscle: 'chest',
      equipment: 'barbell',
      type: 'weight_reps',
    })
    .run();
  appDb.insert(workouts).values({ id: 'w', day: DAY, startedAt: 0 }).run();
  appDb
    .insert(workoutExercises)
    .values({ id: 'we', workoutId: 'w', exerciseId: 'e', sortOrder: 0 })
    .run();
  appDb
    .insert(sets)
    .values({ id: 's', workoutExerciseId: 'we', sortOrder: 0, completed: true })
    .run();

  const { result } = await renderHook(() => useDoneSets(DAY));
  await waitFor(() => expect(mockListeners.size).toBeGreaterThan(0));
  expect(result.current).toEqual([]);

  const write = (patch: Partial<typeof workouts.$inferInsert>) =>
    act(async () => {
      appDb.update(workouts).set(patch).where(eq(workouts.id, 'w')).run();
      mockChanged('workouts');
    });
  await write({ status: 'done', endedAt: 1 });
  await waitFor(() => expect(result.current.map((s) => s.id)).toEqual(['s']));
  await write({ deletedAt: 2 });
  await waitFor(() => expect(result.current).toEqual([]));
});
