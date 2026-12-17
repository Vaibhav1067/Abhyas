import { z } from 'zod';

/** Minutes after local midnight (0–1439): reminder times, quiet hours. */
const minuteOfDay = z.number().int().min(0).max(1439);
const reminder = z.object({ on: z.boolean(), at: minuteOfDay });

export const MODULES = ['gym', 'protein', 'dsa', 'habits', 'deadlines'] as const;
export type ModuleKey = (typeof MODULES)[number];
export type Modules = Record<ModuleKey, boolean>;

const modulesSchema = z.object({
  gym: z.boolean(),
  protein: z.boolean(),
  dsa: z.boolean(),
  habits: z.boolean(),
  deadlines: z.boolean(),
});

/** Reminder preferences (spec §9). Only stored here; the scheduler arrives in Milestone 7. */
export const notificationsSchema = z.object({
  morning: reminder,
  protein: reminder,
  workout: reminder,
  dsa: reminder,
  weeklyReview: reminder,
  water: z.object({ on: z.boolean(), everyHours: z.number().int().min(1).max(6) }),
  deadlines: z.object({ on: z.boolean() }),
  quiet: z.object({ from: minuteOfDay, to: minuteOfDay }),
});
export type NotificationPrefs = z.infer<typeof notificationsSchema>;
export type TimedReminder = 'morning' | 'protein' | 'workout' | 'dsa' | 'weeklyReview';

/** Every key of the `settings` table, its shape and its default. */
export const settingSchemas = {
  onboarded: z.boolean(),
  modules: modulesSchema,
  theme: z.enum(['paper', 'night', 'system']),
  macros: z.boolean(),
  notifications: notificationsSchema,
  leetcodeUser: z.string().max(40),
  /** problems solved before the app (LeetCode sync is Milestone 5) */
  dsaSolvedBefore: z.number().int().min(0),
  /** g per kg behind the suggested protein goal */
  proteinFactor: z.number().min(1.2).max(2.2),
  autoBackup: z.boolean(),
  /** epoch ms of the last automatic backup; 0 = never */
  lastAutoBackupAt: z.number().min(0),
} as const;

export type AppSettings = {
  [K in keyof typeof settingSchemas]: z.infer<(typeof settingSchemas)[K]>;
};
export type SettingKey = keyof AppSettings;

const at = (h: number, m = 0) => h * 60 + m;

export const settingDefaults: AppSettings = {
  onboarded: false,
  modules: { gym: true, protein: true, dsa: true, habits: true, deadlines: true },
  theme: 'system',
  macros: false,
  notifications: {
    morning: { on: true, at: at(8) },
    protein: { on: true, at: at(19) },
    workout: { on: true, at: at(18) },
    dsa: { on: true, at: at(21) },
    weeklyReview: { on: true, at: at(20) },
    water: { on: false, everyHours: 2 },
    deadlines: { on: true },
    quiet: { from: at(23, 30), to: at(7) },
  },
  leetcodeUser: '',
  dsaSolvedBefore: 0,
  proteinFactor: 1.6,
  autoBackup: true,
  lastAutoBackupAt: 0,
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** One stored value, or the default if it is missing or malformed: a bad row never crashes the app. */
export function readSetting<K extends SettingKey>(key: K, stored: unknown): AppSettings[K] {
  const fallback = settingDefaults[key];
  // Objects merge over their default one level deep, so a key added in a later version
  // (a new reminder) does not throw away the user's other choices.
  const candidate =
    isPlainObject(fallback) && isPlainObject(stored)
      ? { ...(fallback as object), ...stored }
      : stored;
  const parsed = settingSchemas[key].safeParse(candidate);
  return parsed.success ? (parsed.data as AppSettings[K]) : fallback;
}

/** All settings from the table's rows; unknown keys are ignored. */
export function readSettings(rows: { key: string; value: unknown }[]): AppSettings {
  const out = { ...settingDefaults } as Record<SettingKey, unknown>;
  for (const row of rows) {
    if (row.key in settingSchemas)
      out[row.key as SettingKey] = readSetting(row.key as SettingKey, row.value);
  }
  return out as AppSettings;
}

type TabKey = 'index' | 'train' | 'fuel' | 'code' | 'plan';

/** Is a tab shown for these modules? Plan holds habits and deadlines, so it hides only when both are off. */
export function tabVisible(tab: TabKey, m: Modules): boolean {
  switch (tab) {
    case 'train':
      return m.gym;
    case 'fuel':
      return m.protein;
    case 'code':
      return m.dsa;
    case 'plan':
      return m.habits || m.deadlines;
    default:
      return true;
  }
}

/** "08:00" for a minute of the day. */
export function formatMinutes(min: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}
