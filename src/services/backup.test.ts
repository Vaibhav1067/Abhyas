import { autoBackupName, buildBackup } from '@/domain/backup';
import { replaceAllData } from '@/features/settings/repo';

import { listSafetyCopies, openSafetyCopy, restoreBackup } from './backup';

/** The backups folder: file name → text. */
const mockFiles = new Map<string, string>();

jest.mock('expo-file-system', () => {
  class File {
    name: string;
    constructor(_dir: unknown, name: string) {
      this.name = name;
    }
    get exists() {
      return mockFiles.has(this.name);
    }
    create() {
      mockFiles.set(this.name, '');
    }
    async write(text: string) {
      mockFiles.set(this.name, text);
    }
    async text() {
      const text = mockFiles.get(this.name);
      if (text === undefined) throw new Error('unreadable');
      return text;
    }
    delete() {
      mockFiles.delete(this.name);
    }
  }
  class Directory {
    exists = true;
    create() {}
    list() {
      return [...mockFiles.keys()].map((name) => new File(this, name));
    }
  }
  return { File, Directory, Paths: { document: '', cache: '' } };
});
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('./notifications', () => ({ cancelAllNotifications: jest.fn() }));
jest.mock('@/features/settings/repo', () => ({
  TABLE_COLUMNS: { settings: { key: { type: 'text', notNull: true, hasDefault: false } } },
  exportTables: () => ({ settings: [{ key: 'current' }] }),
  replaceAllData: jest.fn(),
  resetAllData: jest.fn(),
  setSetting: jest.fn(),
}));

const names = [1, 2, 3, 4].map((d) => autoBackupName(new Date(2026, 10, d, 9).getTime()));
const oldest = names[0];
const replace = jest.mocked(replaceAllData);

beforeEach(() => {
  replace.mockReset();
  mockFiles.clear();
  for (const n of names)
    mockFiles.set(n, JSON.stringify(buildBackup({ settings: [{ key: n }] }, '1.0.0')));
});

async function openOldest() {
  const r = await openSafetyCopy(oldest);
  if (r.kind !== 'ok') throw new Error(r.kind);
  return r.backup;
}

it('restores the oldest copy, saves the current data first and keeps four', async () => {
  await restoreBackup(await openOldest());
  expect(replace).toHaveBeenCalledWith({ settings: [{ key: oldest }] });
  const left = listSafetyCopies().map((c) => c.name);
  expect(left).toHaveLength(4);
  expect(left.slice(1)).toEqual([names[3], names[2], names[1]]);
  expect(mockFiles.get(left[0])).toContain('current');
});

it('a restore that fails deletes no copy', async () => {
  replace.mockImplementation(() => {
    throw new Error('constraint');
  });
  const before = new Map(mockFiles);
  await expect(restoreBackup(await openOldest())).rejects.toThrow('constraint');
  // nor leaves one behind: the data is as it was
  expect(mockFiles).toEqual(before);
});

it('a corrupt or unreadable copy changes nothing', async () => {
  mockFiles.set(oldest, '{"format":"abh');
  const before = new Map(mockFiles);
  expect(await openSafetyCopy(oldest)).toMatchObject({ kind: 'problem', problem: 'notJson' });
  await expect(openSafetyCopy('abhyas-auto-gone.json')).rejects.toThrow();
  expect(mockFiles).toEqual(before);
  expect(replace).not.toHaveBeenCalled();
});
