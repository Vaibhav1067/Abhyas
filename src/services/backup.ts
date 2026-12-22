/** Backup files: export + share, pick + parse, and the weekly automatic copy in the app's folder. */
import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { APP_NAME } from '@/config/app';
import {
  autoBackupDue,
  autoBackupName,
  autoBackupsToPrune,
  type Backup,
  type BackupProblem,
  buildBackup,
  parseBackup,
  safetyCopies,
  type SafetyCopy,
} from '@/domain/backup';
import {
  exportTables,
  replaceAllData,
  resetAllData,
  setSetting,
  TABLE_COLUMNS,
} from '@/features/settings/repo';
import type { AppSettings } from '@/domain/settings';
import { cancelAllNotifications } from '@/services/notifications';
import { strings } from '@/strings';
import { dayKey } from '@/utils/dates';

const appVersion = () => Constants.expoConfig?.version ?? '0.0.0';
const backupJson = () => JSON.stringify(buildBackup(exportTables(), appVersion()));

/** Writes a fresh backup to the cache folder and opens the share sheet. */
export async function shareBackup(): Promise<void> {
  const file = new File(Paths.cache, `abhyas-backup-${dayKey()}.json`);
  file.create({ overwrite: true });
  await file.write(backupJson());
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: strings.backup.shareTitle(APP_NAME),
  });
}

export type PickResult =
  | { kind: 'cancelled' }
  | { kind: 'problem'; problem: BackupProblem; table?: string; column?: string }
  | { kind: 'ok'; backup: Backup };

async function readBackup(file: File): Promise<PickResult> {
  const parsed = parseBackup(await file.text(), { columns: TABLE_COLUMNS });
  if (parsed.ok) return { kind: 'ok', backup: parsed.backup };
  return { kind: 'problem', problem: parsed.problem, table: parsed.table, column: parsed.column };
}

/** Lets the user choose a file and validates it. Nothing is written yet. */
export async function pickBackup(): Promise<PickResult> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets[0]) return { kind: 'cancelled' };
  return readBackup(new File(res.assets[0].uri));
}

const autoBackupDir = () => new Directory(Paths.document, 'backups');
const autoBackupNames = () =>
  autoBackupDir()
    .list()
    .flatMap((f) => (f instanceof File ? [f.name] : []));

/** The automatic backups on this phone, newest first. Never throws. */
export function listSafetyCopies(): SafetyCopy[] {
  try {
    return autoBackupDir().exists ? safetyCopies(autoBackupNames()) : [];
  } catch (e) {
    console.warn('[backup] listing safety copies failed', e);
    return [];
  }
}

/** Reads one of them whole and validates it, like a picked file. Nothing is written yet. */
export const openSafetyCopy = (name: string) => readBackup(new File(autoBackupDir(), name));

/**
 * Writes the current data to the app's backup folder. Returns the time it was taken. A failed write leaves no half-written file behind.
 */
async function writeAutoBackup(): Promise<number> {
  const now = Date.now();
  const dir = autoBackupDir();
  dir.create({ intermediates: true, idempotent: true });
  const file = new File(dir, autoBackupName(now));
  try {
    file.create({ overwrite: true });
    await file.write(backupJson());
  } catch (e) {
    if (file.exists) file.delete();
    throw e;
  }
  return now;
}

/** Keeps only the newest few copies, the one written `at` included. Never throws. */
function pruneAutoBackups(at: number) {
  try {
    for (const old of autoBackupsToPrune(autoBackupNames(), autoBackupName(at)))
      new File(autoBackupDir(), old).delete();
  } catch (e) {
    // an extra file is harmless, and the next copy prunes again
    console.warn('[backup] pruning failed', e);
  }
}

/**
 * Restore and reset first save the current data as an automatic backup, so a wrong file or a
 * mis-tap is recoverable. That copy counts as the latest automatic backup: the restored data's
 * older `lastAutoBackupAt` must not trigger another one that pushes it out.
 */
async function withSafetyCopy(replace: () => void) {
  const at = await writeAutoBackup();
  try {
    replace();
  } catch (e) {
    // nothing changed, so this copy says nothing new; kept, it would push out an older one
    new File(autoBackupDir(), autoBackupName(at)).delete();
    throw e;
  }
  // only now: a restore that fails must not cost the user the copy they were restoring
  pruneAutoBackups(at);
  setSetting('lastAutoBackupAt', at);
  // a timer from the backup's moment is long over, and its notification is gone
  setSetting('focusTimer', null);
  setSetting('restTimer', null);
  await cancelAllNotifications();
}

/** Replaces all data with a validated backup, in one transaction, after a safety copy. */
export const restoreBackup = (backup: Backup) =>
  withSafetyCopy(() => replaceAllData(backup.tables));

/** Deletes all data after a safety copy; the root guard then shows onboarding. */
export const resetEverything = () => withSafetyCopy(resetAllData);

/** On app start: if the weekly backup is due, write one. Never throws. */
export async function runAutoBackup(
  s: Pick<AppSettings, 'autoBackup' | 'lastAutoBackupAt' | 'onboarded'>,
) {
  if (!s.onboarded || !s.autoBackup || !autoBackupDue(s.lastAutoBackupAt, Date.now())) return;
  try {
    const at = await writeAutoBackup();
    pruneAutoBackups(at);
    setSetting('lastAutoBackupAt', at);
  } catch (e) {
    // a full disk must not stop the app opening; it simply tries again next launch
    console.warn('[backup] automatic backup failed', e);
  }
}
