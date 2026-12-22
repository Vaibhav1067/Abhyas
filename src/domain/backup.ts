import { z } from 'zod';

import journal from '@/db/migrations/meta/_journal.json';

export const BACKUP_FORMAT = 'abhyas-backup';
/** Schema version = number of applied drizzle migrations; bumps with every `npm run db:generate`. */
export const SCHEMA_VERSION = journal.entries.length;

export type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;

const envelopeSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  appVersion: z.string(),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.number().int().min(0),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});
export type Backup = z.infer<typeof envelopeSchema>;

/**
 * Upgrades a backup's tables from schema version `v` to `v + 1`, keyed by `v`. Add one only when a
 * migration renames a column or adds a NOT NULL column without a default. A version with no step
 * passes through unchanged: the column checks below and the import transaction still reject rows
 * that don't fit, and new columns with defaults are filled in by the insert.
 */
export type BackupMigration = (tables: Tables) => Tables;
export const backupMigrations: Record<number, BackupMigration> = {};

export type BackupProblem =
  'notJson' | 'notBackup' | 'newer' | 'unknownTable' | 'unknownColumn' | 'badValue';

export type ParseResult =
  | { ok: true; backup: Backup }
  | { ok: false; problem: BackupProblem; table?: string; column?: string };

/** What a backup value must look like to be inserted into a column. */
export type ColumnSpec = {
  type: 'integer' | 'real' | 'text' | 'boolean' | 'json' | 'any';
  notNull: boolean;
  hasDefault: boolean;
};

type ParseOptions = {
  /** column specs (by Drizzle property name) of every table, by SQL table name */
  columns: Record<string, Record<string, ColumnSpec>>;
  schemaVersion?: number;
  migrations?: Record<number, BackupMigration>;
};

export function buildBackup(tables: Tables, appVersion: string, now = Date.now()): Backup {
  return {
    format: BACKUP_FORMAT,
    appVersion,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now,
    tables,
  };
}

/**
 * Reads a backup file into tables shaped like the current schema, or says why it can't.
 * Nothing touches the database here; the import itself is one transaction, so a file that
 * passes this but still breaks a constraint rolls back whole.
 */
export function parseBackup(text: string, opts: ParseOptions): ParseResult {
  const { columns, schemaVersion = SCHEMA_VERSION, migrations = backupMigrations } = opts;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, problem: 'notJson' };
  }
  const env = envelopeSchema.safeParse(json);
  if (!env.success) return { ok: false, problem: 'notBackup' };
  const backup = env.data;

  if (backup.schemaVersion > schemaVersion) return { ok: false, problem: 'newer' };
  let tables = backup.tables;
  for (let v = backup.schemaVersion; v < schemaVersion; v++) {
    tables = migrations[v]?.(tables) ?? tables;
  }

  for (const [table, rows] of Object.entries(tables)) {
    const specs = columns[table];
    if (!specs) return { ok: false, problem: 'unknownTable', table };
    for (const row of rows) {
      const column = Object.keys(row).find((k) => !specs[k]);
      if (column) return { ok: false, problem: 'unknownColumn', table, column };
      const bad = Object.entries(specs).find(([k, spec]) => !valueFits(row[k], spec));
      if (bad) return { ok: false, problem: 'badValue', table, column: bad[0] };
    }
  }
  return { ok: true, backup: { ...backup, schemaVersion, tables } };
}

function valueFits(v: unknown, spec: ColumnSpec): boolean {
  // undefined = column absent, so the insert uses the default; explicit null never does
  if (v === undefined) return !spec.notNull || spec.hasDefault;
  if (v === null) return !spec.notNull;
  switch (spec.type) {
    case 'integer':
      return Number.isInteger(v);
    case 'real':
      return typeof v === 'number' && Number.isFinite(v);
    case 'text':
      return typeof v === 'string';
    case 'boolean':
      return typeof v === 'boolean';
    default:
      return true;
  }
}

/** Bookkeeping tables the user never sees in a preview. */
const INTERNAL_TABLES = new Set(['seed_meta']);

/** Rows per table for the import preview: non-empty user tables, largest first. */
export function backupSummary(b: Backup): { table: string; rows: number }[] {
  return Object.entries(b.tables)
    .map(([table, rows]) => ({ table, rows: rows.length }))
    .filter((t) => t.rows > 0 && !INTERNAL_TABLES.has(t.table))
    .sort((a, b) => b.rows - a.rows || a.table.localeCompare(b.table));
}

export const AUTO_BACKUP_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
export const AUTO_BACKUPS_KEPT = 4;

/** Weekly: due when the last automatic backup is 7+ days old (or never happened). */
export const autoBackupDue = (lastAt: number, now: number) =>
  lastAt <= 0 || now - lastAt >= AUTO_BACKUP_EVERY_MS || now < lastAt;

/**
 * Auto-backup file name (also used for the safety copy before a restore or reset); it sorts by
 * time, so pruning keeps the newest names. Seconds keep two copies in one minute apart.
 */
export function autoBackupName(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, '0');
  return `abhyas-auto-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.json`;
}

export type SafetyCopy = { name: string; at: number };

/** The automatic backups among a folder's file names, newest first, with the time in each name. */
export const safetyCopies = (names: readonly string[]): SafetyCopy[] =>
  names
    .flatMap((name) => {
      const m = /^abhyas-auto-(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)(\d\d)\.json$/.exec(name);
      if (!m) return [];
      const [y, mo, d, h, min, s] = m.slice(1).map(Number);
      return [{ name, at: new Date(y, mo - 1, d, h, min, s).getTime() }];
    })
    .sort((a, b) => b.at - a.at);

/**
 * Which auto-backup files to delete so only `keep` remain: the one just written always stays
 * (even if the clock went back and it sorts oldest), plus the newest others.
 */
export function autoBackupsToPrune(
  names: string[],
  justWritten: string,
  keep = AUTO_BACKUPS_KEPT,
): string[] {
  return names
    .filter((n) => n !== justWritten && /^abhyas-auto-.*\.json$/.test(n))
    .sort()
    .reverse()
    .slice(keep - 1);
}
