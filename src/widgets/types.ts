/** The contract between the widget data (ops.ts), the drawings (draw/) and the native names in app.json. */
import type { ColorTokens } from '@/theme/tokens';

/** Must match `widgets[].name` in app.json. */
export const WIDGET_NAMES = [
  'ProteinDial',
  'Chronograph',
  'Rituals',
  'Climb',
  'Glass',
  'QuickPad',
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
  /** habits due today, undone first */
  habits: WidgetHabit[] | null;
  gym: { running: boolean } | null;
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
  | { type: 'open'; path: '/' | '/fuel' | '/code' | '/code/log' | '/train' | '/plan/habits' };
