import { renderHook, waitFor } from '@testing-library/react-native';

import { db as appDb } from '@/db/client';
import * as schema from '@/db/schema';

import { useDayEntries } from './repo';

jest.mock('expo-sqlite', () => ({
  addDatabaseChangeListener: () => ({ remove: () => {} }),
}));
jest.mock('@/db/client', () => {
  const Database = jest.requireActual('better-sqlite3');
  const { drizzle } = jest.requireActual('drizzle-orm/better-sqlite3');
  const { migrate } = jest.requireActual('drizzle-orm/better-sqlite3/migrator');
  const db = drizzle(new Database(':memory:'));
  migrate(db, { migrationsFolder: 'src/db/migrations' });
  return { db };
});

it('entries are never called fresh while they still belong to the day before', async () => {
  appDb
    .insert(schema.foodEntries)
    .values({ id: 'f', day: '2026-12-21', mealSlot: 'lunch', quantity: 1, proteinG: 130 })
    .run();
  const seen: [string, number][] = [];
  const { rerender } = await renderHook(
    ({ day }: { day: string }) => {
      const { entries, fresh } = useDayEntries(day);
      if (fresh) seen.push([day, entries.length]);
    },
    { initialProps: { day: '2026-12-22' } },
  );
  await waitFor(() => expect(seen.at(-1)).toEqual(['2026-12-22', 0]));
  await rerender({ day: '2026-12-21' });
  await waitFor(() => expect(seen.at(-1)).toEqual(['2026-12-21', 1]));
  expect(seen).not.toContainEqual(['2026-12-21', 0]);
});
