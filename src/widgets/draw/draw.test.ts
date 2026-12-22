import type { JSX } from 'react';
import { PixelRatio } from 'react-native';

import { night, paper } from '@/theme/tokens';

import { WIDGET_NAMES, type WidgetData, type WidgetHabit, type WidgetName } from '../types';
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
const fresh: WidgetData = {
  dateLabel: 'Tue 22 Dec',
  protein: { grams: 0, goalG: 120, fave: null },
  water: { ml: 0, goalMl: 3000 },
  dsa: { solvedToday: 0, todayTarget: 2, solved: 0, target: 200, daysLeft: 136 },
  habits: [habit(1, false), { ...habit(2, false, 'Pages'), target: 20, value: 0 }],
  gym: { running: false },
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
  gym: { running: true },
};
const over: WidgetData = {
  ...full,
  protein: { grams: 1840, goalG: 120, fave: null },
  water: { ml: 12500, goalMl: 3000 },
  dsa: { solvedToday: 9, todayTarget: 2, solved: 1240, target: 200, daysLeft: -3 },
  habits: [habit(1, true), habit(2, true)],
};
const noGoals: WidgetData = {
  ...full,
  protein: { grams: 40, goalG: 0, fave: null },
  water: { ml: 500, goalMl: 0 },
  dsa: { solvedToday: 0, todayTarget: 0, solved: 0, target: 0, daysLeft: 0 },
  habits: [],
};
const off: WidgetData = {
  dateLabel: 'Tue 22 Dec',
  protein: null,
  water: null,
  dsa: null,
  habits: null,
  gym: null,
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
