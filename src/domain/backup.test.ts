import {
  autoBackupDue,
  autoBackupName,
  autoBackupsToPrune,
  AUTO_BACKUP_EVERY_MS,
  BACKUP_FORMAT,
  backupSummary,
  buildBackup,
  type ColumnSpec,
  parseBackup,
  safetyCopies,
  SCHEMA_VERSION,
} from './backup';

const col = (type: ColumnSpec['type'], notNull = true, hasDefault = false): ColumnSpec => ({
  type,
  notNull,
  hasDefault,
});
const columns = {
  settings: {
    key: col('text'),
    value: col('json'),
    createdAt: col('integer', true, true),
    updatedAt: col('integer', true, true),
  },
  habits: { id: col('text', true, true), name: col('text'), target: col('integer', false) },
};
const tables = {
  settings: [{ key: 'theme', value: 'night', createdAt: 1, updatedAt: 1 }],
  habits: [
    { id: 'a', name: 'Read' },
    { id: 'b', name: 'Stretch' },
  ],
};
const file = (over: object = {}) =>
  JSON.stringify({ ...buildBackup(tables, '0.1.0', 1000), ...over });

describe('parseBackup', () => {
  it('round-trips a fresh export', () => {
    const r = parseBackup(file(), { columns });
    expect(r).toEqual({ ok: true, backup: expect.objectContaining({ tables, exportedAt: 1000 }) });
  });

  it.each([
    ['not JSON', '{ nope', 'notJson'],
    ['another app’s JSON', JSON.stringify({ hello: 1 }), 'notBackup'],
    ['a wrong format tag', file({ format: 'other' }), 'notBackup'],
    ['rows that are not objects', file({ tables: { habits: [1, 2] } }), 'notBackup'],
    ['a newer schema', file({ schemaVersion: SCHEMA_VERSION + 1 }), 'newer'],
    ['an unknown table', file({ tables: { weather: [] } }), 'unknownTable'],
    [
      'an unknown column',
      file({ tables: { habits: [{ id: 'a', colour: 'red' }] } }),
      'unknownColumn',
    ],
  ])('rejects %s', (_label, text, problem) => {
    expect(parseBackup(text, { columns })).toMatchObject({ ok: false, problem });
  });

  it.each([
    ['text in an integer column', { id: 'a', name: 'Read', target: '120g' }, 'target'],
    ['a fraction in an integer column', { id: 'a', name: 'Read', target: 1.5 }, 'target'],
    ['null in a NOT NULL column', { id: 'a', name: null }, 'name'],
    ['a missing NOT NULL column without default', { id: 'a' }, 'name'],
    ['a number in a text column', { id: 'a', name: 7 }, 'name'],
  ])('rejects %s, naming table and column', (_label, row, column) => {
    expect(parseBackup(file({ tables: { habits: [row] } }), { columns })).toEqual({
      ok: false,
      problem: 'badValue',
      table: 'habits',
      column,
    });
  });

  it('accepts missing columns that have a default, and null in nullable ones', () => {
    const text = file({ tables: { habits: [{ name: 'Read', target: null }] } });
    expect(parseBackup(text, { columns }).ok).toBe(true);
  });

  it('migrates an older schema step by step', () => {
    const old = file({ schemaVersion: 1, tables: { habits: [{ id: 'a', title: 'Read' }] } });
    const migrations = {
      1: (t: Record<string, Record<string, unknown>[]>) => ({
        habits: t.habits.map(({ title, ...rest }) => ({ ...rest, name: title })),
      }),
      2: (t: Record<string, Record<string, unknown>[]>) => t,
    };
    const r = parseBackup(old, { columns, schemaVersion: 3, migrations });
    expect(r.ok && r.backup.tables.habits).toEqual([{ id: 'a', name: 'Read' }]);
    expect(r.ok && r.backup.schemaVersion).toBe(3);
  });

  it('passes an older schema through unchanged when no step is needed', () => {
    const r = parseBackup(file({ schemaVersion: 1 }), {
      columns,
      schemaVersion: 2,
      migrations: {},
    });
    expect(r.ok && r.backup.tables).toEqual(tables);
    expect(r.ok && r.backup.schemaVersion).toBe(2);
  });

  it('a backup missing a table is still fine (it imports as empty)', () => {
    expect(parseBackup(file({ tables: { habits: [] } }), { columns }).ok).toBe(true);
  });
});

it('backupSummary lists non-empty user tables, largest first', () => {
  const b = buildBackup({ ...tables, tasks: [], seed_meta: [{ id: 1, version: 1 }] }, '0.1.0');
  expect(backupSummary(b)).toEqual([
    { table: 'habits', rows: 2 },
    { table: 'settings', rows: 1 },
  ]);
  expect(b.format).toBe(BACKUP_FORMAT);
});

describe('auto backup', () => {
  const now = new Date(2026, 11, 17, 9, 5).getTime();
  it('is due when never run, after 7 days, or if the clock went back', () => {
    expect(autoBackupDue(0, now)).toBe(true);
    expect(autoBackupDue(now - AUTO_BACKUP_EVERY_MS, now)).toBe(true);
    expect(autoBackupDue(now - AUTO_BACKUP_EVERY_MS + 60_000, now)).toBe(false);
    expect(autoBackupDue(now + 60_000, now)).toBe(true);
  });

  it('names files by local time so they sort', () => {
    expect(autoBackupName(now)).toBe('abhyas-auto-2026-12-17-090500.json');
  });

  it('lists copies newest first with the time from the name, ignoring other files', () => {
    const older = autoBackupName(now - 60_000);
    expect(safetyCopies([older, 'notes.json', 'abhyas-auto-x.json', autoBackupName(now)])).toEqual([
      { name: autoBackupName(now), at: now },
      { name: older, at: now - 60_000 },
    ]);
  });

  it('prunes all but the newest, ignoring other files', () => {
    const names = [
      'abhyas-auto-2026-11-19-0900.json',
      'abhyas-auto-2026-12-17-0905.json',
      'notes.json',
      'abhyas-auto-2026-12-03-0900.json',
      'abhyas-auto-2026-11-26-0900.json',
      'abhyas-auto-2026-12-10-0900.json',
    ];
    expect(autoBackupsToPrune(names, names[1], 4)).toEqual(['abhyas-auto-2026-11-19-0900.json']);
  });

  it('never prunes the file just written, even if the clock went back', () => {
    const names = [
      'abhyas-auto-2026-12-01-0900.json',
      'abhyas-auto-2026-12-02-0900.json',
      'abhyas-auto-2026-12-03-0900.json',
      'abhyas-auto-2026-12-04-0900.json',
      'abhyas-auto-2020-01-01-0000.json',
    ];
    expect(autoBackupsToPrune(names, names[4], 4)).toEqual(['abhyas-auto-2026-12-01-0900.json']);
  });
});
