import { z } from 'zod';

import { scoreWeightDefaults, scoreWeightsSchema } from './dayscore';
import { EFFORTS } from './effort';
import { focusConfigDefaults, focusConfigSchema, focusStateSchema } from './focus';
import { FREEZES_PER_MONTH } from './habits';
import { SKY_KINDS } from './sky';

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

/** Reminder preferences (spec §9); domain/reminders turns them into notifications. */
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

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const override = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('day'), programDayId: z.string() }),
  z.object({ kind: z.literal('rest') }),
  z.object({ kind: z.literal('skip') }),
]);

export const MAX_HABIT_FREEZES = 5;

/** `app` follows the app's own theme; `smoked` is Night with some wallpaper showing through. */
export const WIDGET_LOOKS = ['app', 'paper', 'night', 'smoked'] as const;
export type WidgetLook = (typeof WIDGET_LOOKS)[number];
export const EMBER_STREAKS = ['longest', 'gym', 'protein', 'dsa', 'habits'] as const;
export type EmberStreak = (typeof EMBER_STREAKS)[number];
export const HEAT_SOURCES = ['dsa', 'gym', 'habits'] as const;
export type HeatSource = (typeof HEAT_SOURCES)[number];

/** Every key of the `settings` table, its shape and its default. */
export const settingSchemas = {
  onboarded: z.boolean(),
  modules: modulesSchema,
  theme: z.enum(['paper', 'night', 'system']),
  macros: z.boolean(),
  notifications: notificationsSchema,
  leetcodeUser: z.string().max(40),
  /** problems solved before the app; LeetCode sync can fill it */
  dsaSolvedBefore: z.number().int().min(0),
  /** the last LeetCode sync: public solved counts and recent accepted problems */
  leetcodeSync: z
    .object({
      at: z.number(),
      total: z.number().int().min(0),
      easy: z.number().int().min(0),
      medium: z.number().int().min(0),
      hard: z.number().int().min(0),
      recent: z.array(z.object({ title: z.string(), slug: z.string(), at: z.number() })),
    })
    .nullable(),
  /** the log form's running stopwatch, as its start instant (survives a killed app) */
  codeTimer: z.number().nullable(),
  focusConfig: focusConfigSchema,
  /** the running focus phase, as timestamps (survives a killed app) */
  focusTimer: focusStateSchema.nullable(),
  /** g per kg behind the suggested protein goal */
  proteinFactor: z.number().min(1.2).max(2.2),
  /** misses a month that don't end a habit streak */
  habitFreezes: z.number().int().min(0).max(MAX_HABIT_FREEZES),
  autoBackup: z.boolean(),
  /** epoch ms of the last automatic backup; 0 = never */
  lastAutoBackupAt: z.number().min(0),
  /** progressive-overload step, kg (spec §7.2) */
  overload: z.object({
    upperKg: z.number().min(0.5).max(10),
    lowerKg: z.number().min(0.5).max(20),
  }),
  /**
   * The running rest timer as an end time, never a countdown, so it survives the app being killed
   * (spec §12). `notificationId` is the scheduled "rest is over" notification.
   */
  restTimer: z
    .object({
      endsAt: z.number(),
      totalSec: z.number().int().min(1),
      notificationId: z.string().nullable(),
    })
    .nullable(),
  /** the running stopwatch of a timed set, as its start instant (survives a killed app) */
  setTimer: z.object({ setId: z.string(), startedAt: z.number() }).nullable(),
  /** the live workout: one exercise at a time, or every exercise in a list */
  workoutView: z.enum(['focus', 'list']),
  /** how hard the running workout was started (see domain/effort) */
  workoutEffort: z.enum(EFFORTS),
  /** per-day changes to the split (swap, move, rest, skip) and the missed day already offered */
  trainPlan: z.object({ overrides: z.record(dayKey, override), missedHandled: dayKey.nullable() }),
  /** section keys of the Today board; plain strings, domain/today drops the ones it doesn't know */
  todayLayout: z.object({ order: z.array(z.string()), hidden: z.array(z.string()) }),
  weather: z.object({ on: z.boolean(), city: z.string().max(60) }),
  /** the last weather reading, good for an hour */
  weatherCache: z
    .object({
      city: z.string(),
      place: z.string(),
      tempC: z.number(),
      at: z.number(),
      sky: z.enum(SKY_KINDS).optional(),
      sun: z.object({ rise: z.number(), set: z.number() }).optional(),
    })
    .nullable(),
  /** how much each part counts in the Day Score */
  scoreWeights: scoreWeightsSchema,
  /** how the home-screen widgets look, and what Ember and Heatmap follow */
  widgets: z.object({
    look: z.enum(WIDGET_LOOKS),
    ember: z.enum(EMBER_STREAKS),
    heat: z.enum(HEAT_SOURCES),
  }),
  /** the little Mochi at the foot of Today */
  mochiOnToday: z.boolean(),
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
  leetcodeSync: null,
  codeTimer: null,
  focusConfig: focusConfigDefaults,
  focusTimer: null,
  proteinFactor: 1.6,
  habitFreezes: FREEZES_PER_MONTH,
  autoBackup: true,
  lastAutoBackupAt: 0,
  overload: { upperKg: 2.5, lowerKg: 5 },
  restTimer: null,
  setTimer: null,
  workoutView: 'focus',
  workoutEffort: 'normal',
  trainPlan: { overrides: {}, missedHandled: null },
  scoreWeights: scoreWeightDefaults,
  todayLayout: { order: [], hidden: [] },
  weather: { on: false, city: '' },
  weatherCache: null,
  widgets: { look: 'app', ember: 'longest', heat: 'dsa' },
  mochiOnToday: true,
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
