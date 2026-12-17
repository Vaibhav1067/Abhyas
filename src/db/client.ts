import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { openDatabaseSync } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import migrations from './migrations/migrations';
import * as schema from './schema';
import { runSeeds } from './seed/runner';

export const DB_NAME = 'abhyas.db';

// shortcut: opening happens at import, so a failure here throws before the error screen can show; make it lazy if this ever fails in the field.
// Change listener powers useLiveQuery; WAL keeps reads fast while writes happen.
const sqlite = openDatabaseSync(DB_NAME, { enableChangeListener: true });
sqlite.execSync('PRAGMA journal_mode = WAL;');

export const db = drizzle(sqlite, { schema });
export type Db = typeof db;

type DbState = { ready: boolean; error?: Error };

/**
 * Runs pending migrations, then pending seed steps. Render nothing until `ready`; show `error` calmly.
 * Uses `migrate` (what drizzle's useMigrations wraps) so seeding chains after it in one promise.
 */
export function useDatabase(): DbState {
  const [state, setState] = useState<DbState>({ ready: false });

  useEffect(() => {
    migrate(db, migrations)
      .then(() => {
        // FKs go on only after migrating: drizzle wraps migrations in a transaction, where a table
        // rebuild's `PRAGMA foreign_keys=OFF` is ignored, so dropping the old table would cascade-delete children.
        sqlite.execSync('PRAGMA foreign_keys = ON;');
        const version = runSeeds(db);
        console.log(`[db] migrations applied, seed version ${version}`);
        setState({ ready: true });
      })
      .catch((e: unknown) => {
        console.error('[db] startup failed', e);
        setState({ ready: false, error: e instanceof Error ? e : new Error(String(e)) });
      });
  }, []);

  return state;
}
