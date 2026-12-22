/** The contract between the widget data (ops.ts), the drawings (draw/) and the native names in app.json. */
import type { MochiPose } from '@/domain/mochi';
import type { HeatSource } from '@/domain/settings';
import type { Countdown } from '@/domain/tasks';
import type { BriefInput, Streak } from '@/domain/today';
import type { ColorTokens } from '@/theme/tokens';

/** Must match `widgets[].name` in app.json. */
export const WIDGET_NAMES = [
  'ProteinDial',
  'Chronograph',
  'Rituals',
  'Climb',
  'Glass',
  'QuickPad',
  'Brief',
  'Ember',
  'GymWeek',
  'NextUp',
  'Moon',
  'Heatmap',
  'Mochi',
] as const;
export type WidgetName = (typeof WIDGET_NAMES)[number];

export type WidgetHabit = {
  id: string;
  name: string;
  /** done today, or for a counted habit its amount reached */
  done: boolean;
  /** what one tap adds; a yes/no habit is ticked or unticked */
  step: number;
  value: number;
  target: number;
};

/** Everything the widgets show, for one day. Modules switched off in Settings are null. */
export type WidgetData = {
  /** "Tue 22 Dec" */
  dateLabel: string;
  /** `fave` is the favourite food the second button logs (one default serving) */
  protein: {
    grams: number;
    goalG: number;
    fave: { foodId: string; name: string; grams: number } | null;
  } | null;
  water: { ml: number; goalMl: number } | null;
  dsa: {
    solvedToday: number;
    todayTarget: number;
    solved: number;
    target: number;
    daysLeft: number;
  } | null;
  /** habits due today, in the user's own order */
  habits: WidgetHabit[] | null;
  gym: { running: boolean; week: GymWeek } | null;
  /** the Today board's sentence: "Push day. 28 g of protein to go. Two problems." */
  brief: string;
  /** the streak picked in Settings, or the longest; null when its module is off */
  streak: Streak | null;
  /** `next` is the first open task with a date, late ones first */
  deadlines: { next: ({ id: string; title: string } & Countdown) | null } | null;
  /** 0-100; null when nothing counts today */
  score: number | null;
  /** HEAT_WEEKS whole weeks, Monday first, ending with this week; null when its module is off */
  heat: { source: HeatSource; levels: HeatLevel[]; today: number } | null;
  mochi: MochiPose;
};

export const HEAT_WEEKS = 16;
/** 0 = nothing that day … 4 = a big day; null = still to come */
export type HeatLevel = 0 | 1 | 2 | 3 | 4 | null;

/** Monday to Sunday of this week. */
export type GymWeek = {
  /** a finished workout that day */
  done: boolean[];
  /** index of today, 0 = Monday */
  today: number;
  /** today's session: its split day name, or what stands in for one; null with no split */
  session: BriefInput['session'];
};

export type WidgetProps = {
  /** null: nothing to read yet (app never opened, or not onboarded) → a calm "open the app" tile */
  data: WidgetData | null;
  c: ColorTokens;
  /** the widget's real size on the home screen, dp */
  width: number;
  height: number;
};

/**
 * What a tap does. Spread `tap({ ... })` (actions.ts) on a library widget; the handler in task.tsx
 * writes to the DB and redraws without opening the app. `open` is a path inside the app.
 */
export type WidgetAction =
  | { type: 'protein'; grams: number }
  | { type: 'food'; foodId: string }
  | { type: 'water'; ml: number }
  /** `done` is the state wanted, not a toggle: a second impatient tap must not undo the first */
  | { type: 'habit'; habitId: string; done: boolean }
  | { type: 'open'; path: OpenPath };

export type OpenPath =
  | '/'
  | '/fuel'
  | '/code'
  | '/code/log'
  | '/train'
  | '/plan/habits'
  | '/plan/tasks'
  | '/insights'
  | `/plan/task?id=${string}`;
