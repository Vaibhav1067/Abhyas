import type { JSX } from 'react';
import { PixelRatio } from 'react-native';

import { night, paper } from '@/theme/tokens';

import {
  type GymWeek,
  HEAT_WEEKS,
  type HeatLevel,
  WIDGET_NAMES,
  type WidgetData,
  type WidgetHabit,
  type WidgetName,
} from '../types';
import { draw } from './index';

// the library reads its native module on import; drawing needs none of it
jest.mock('react-native-android-widget/src/NativeAndroidWidget', () => ({ default: {} }), {
  virtual: true,
});

const habit = (i: number, done: boolean, name = `Habit ${i}`): WidgetHabit => ({
  id: `h${i}`,
  name,
  done,
  step: 1,
  value: done ? 1 : 0,
  target: 1,
});
const week = (days: number[], session: GymWeek['session']): GymWeek => ({
  done: Array.from({ length: 7 }, (_, i) => days.includes(i)),
  today: 1,
  session,
});
/** today is a Tuesday: the last five days of the grid are still to come */
const heat = (level: (i: number) => HeatLevel): WidgetData['heat'] => ({
  source: 'dsa',
  today: HEAT_WEEKS * 7 - 6,
  levels: Array.from({ length: HEAT_WEEKS * 7 }, (_, i) =>
    i > HEAT_WEEKS * 7 - 6 ? null : level(i),
  ),
});
const fresh: WidgetData = {
  dateLabel: 'Tue 22 Dec',
  protein: { grams: 0, goalG: 120, fave: null },
  water: { ml: 0, goalMl: 3000 },
  dsa: { solvedToday: 0, todayTarget: 2, solved: 0, target: 200, daysLeft: 136 },
  habits: [habit(1, false), { ...habit(2, false, 'Pages'), target: 20, value: 0 }],
  gym: { running: false, week: week([], { day: 'Pull' }) },
  brief: 'Pull day. 120 g of protein to go. Two problems.',
  streak: { key: 'gym', days: 0 },
  deadlines: { next: null },
  score: 0,
  heat: heat(() => 0),
  mochi: 'sleepy',
};
const full: WidgetData = {
  dateLabel: 'Wed 23 Dec',
  protein: {
    grams: 91.6,
    goalG: 120,
    fave: { foodId: 'f1', name: 'Chicken breast, grilled with lemon', grams: 31.2 },
  },
  water: { ml: 1750, goalMl: 3000 },
  dsa: { solvedToday: 1, todayTarget: 3, solved: 47, target: 200, daysLeft: 1 },
  habits: Array.from({ length: 14 }, (_, i) =>
    i === 3
      ? { ...habit(i, false, 'Read a chapter of a book before bed'), target: 8, value: 3 }
      : habit(i, i > 6),
  ),
  gym: { running: true, week: week([0, 1, 3], 'running') },
  brief: 'Workout running. 28 g of protein to go. Two problems, one review. Three tasks due.',
  streak: { key: 'dsa', days: 12 },
  deadlines: {
    next: {
      id: 't1',
      title: 'Submit the operating systems assignment, second draft',
      state: 'upcoming',
      days: 2,
      minutes: 3120,
    },
  },
  score: 62,
  heat: heat((i) => (i % 5) as HeatLevel),
  mochi: 'flex',
};
const over: WidgetData = {
  ...full,
  protein: { grams: 1840, goalG: 120, fave: null },
  water: { ml: 12500, goalMl: 3000 },
  dsa: { solvedToday: 9, todayTarget: 2, solved: 1240, target: 200, daysLeft: -3 },
  habits: [habit(1, true), habit(2, true)],
  gym: { running: false, week: week([0, 1, 2, 3, 4, 5, 6], 'done') },
  streak: { key: 'habits', days: 1204 },
  deadlines: { next: { id: 't2', title: 'Fees', state: 'overdue', days: 0, minutes: 45 } },
  score: 100,
  heat: heat(() => 4),
  mochi: 'crown',
};
const noGoals: WidgetData = {
  ...full,
  protein: { grams: 40, goalG: 0, fave: null },
  water: { ml: 500, goalMl: 0 },
  dsa: { solvedToday: 0, todayTarget: 0, solved: 0, target: 0, daysLeft: 0 },
  habits: [],
  gym: { running: false, week: week([], null) },
  brief: 'All clear.',
  deadlines: { next: { id: 't3', title: 'Exam', state: 'today', days: 0, minutes: null } },
  score: null,
  mochi: 'chai',
};
const off: WidgetData = {
  dateLabel: 'Tue 22 Dec',
  protein: null,
  water: null,
  dsa: null,
  habits: null,
  gym: null,
  brief: 'All clear.',
  streak: null,
  deadlines: null,
  score: null,
  heat: null,
  mochi: 'hello',
};
const DATA = { fresh, full, over, noGoals, off, none: null };

/** minimum sizes from app.json */
const MIN: Record<WidgetName, [number, number]> = {
  ProteinDial: [110, 110],
  Chronograph: [250, 110],
  Rituals: [250, 110],
  Climb: [110, 110],
  Glass: [40, 110],
  QuickPad: [110, 110],
  Brief: [250, 110],
  Ember: [40, 40],
  GymWeek: [250, 40],
  NextUp: [110, 40],
  Moon: [110, 110],
  Heatmap: [250, 110],
  Mochi: [110, 110],
};

type Node = { props: Record<string, unknown> & { children?: JSX.Element | JSX.Element[] } };
type Tapped = { label: unknown; w: number; h: number };

function walk(el: Node, seen: { values: string[]; taps: Tapped[] }) {
  const { children, ...props } = el.props;
  seen.values.push(
    JSON.stringify(props, (key, v) => {
      if (v === undefined) return `undefined:${key}`;
      return typeof v === 'number' && !Number.isFinite(v) ? `NaN:${key}` : v;
    }),
  );
  const style = props.style as { width: unknown; height: unknown };
  if (props.clickAction && typeof style.width === 'number' && typeof style.height === 'number')
    seen.taps.push({ label: props.accessibilityLabel, w: style.width, h: style.height });
  else if (props.clickAction) seen.taps.push({ label: props.accessibilityLabel, w: 40, h: 40 });
  for (const child of [children ?? []].flat()) walk(child as unknown as Node, seen);
}

describe.each([1, 1.3, 2])('at font scale %s', (fontScale) => {
  beforeAll(() => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(fontScale);
  });
  afterAll(() => jest.restoreAllMocks());

  describe.each(WIDGET_NAMES)('%s', (name) => {
    it.each(Object.entries(DATA))('draws %s data at every size in both themes', (_, data) => {
      const [w, h] = MIN[name];
      const sizes = [1, 1.5, 2].flatMap((kw) => [1, 1.6, 2].map((kh) => [w * kw, h * kh]));
      for (const c of [paper, night]) {
        for (const [width, height] of [...sizes, [0, 0]]) {
          const seen = { values: [], taps: [] } as { values: string[]; taps: Tapped[] };
          walk(draw(name, { data, c, width, height }) as unknown as Node, seen);
          const all = seen.values.join('\n');
          expect(all).not.toMatch(/NaN|null|undefined|Infinity|\b0\/0\b|"(width|height|r)":-/);
          expect(all).not.toMatch(/(width|height|r|rx)="-/);
          for (const tapped of seen.taps) {
            expect(tapped.label).toBeTruthy();
            if (width >= w) {
              expect(tapped.w).toBeGreaterThanOrEqual(40);
              expect(tapped.h).toBeGreaterThanOrEqual(40);
            }
          }
        }
      }
    });
  });

  it('Rituals: a ticked habit keeps its place, unless some do not fit', () => {
    const order = (habits: WidgetHabit[]) => {
      const seen = { values: [], taps: [] } as { values: string[]; taps: Tapped[] };
      const props = { data: { ...full, habits }, c: paper, width: 250, height: 110 };
      walk(draw('Rituals', props) as unknown as Node, seen);
      return seen.taps.slice(1).map((tapped) => tapped.label);
    };
    expect(order([habit(1, true), habit(2, false)])).toEqual([
      'Habit 1, done',
      'Habit 2, not done',
    ]);
    const many = Array.from({ length: 14 }, (_, i) => habit(i, i < 7));
    expect(order(many)[0]).toBe('Habit 7, not done');
  });

  it('keeps the Quick Pad words under the liquid surface', () => {
    expect.assertions(4 * 3 * 2 * 2);
    for (const width of [90, 110, 165, 220])
      for (const height of [90, 110, 220])
        for (const data of [full, { ...full, gym: null }]) {
          const pads = draw('QuickPad', { data, c: night, width, height }).props.children;
          for (const pad of pads.slice(0, 2)) {
            const [liquid, main] = pad.props.children;
            const outline = /<path d="M([^"]*)Z"/.exec(liquid.props.svg)?.[1] ?? '';
            // the last two points close the shape along the bottom
            const ys = outline
              .split('L')
              .slice(0, -2)
              .map((q) => Number(q.split(' ')[1]));
            const { marginTop, fontSize } = main.props.style;
            const wordsTop = marginTop + (1.158 - 0.7) * fontSize;
            expect(wordsTop).toBeGreaterThan(Math.max(...ys) + 1.5);
          }
        }
  });
});
