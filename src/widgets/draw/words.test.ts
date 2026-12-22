import { PixelRatio } from 'react-native';

import type { Countdown } from '@/domain/tasks';
import { font, night } from '@/theme/tokens';

import type { WidgetData, WidgetName } from '../types';
import { draw } from './index';
import { textEm } from './kit';
import { countdownWords, isUrgent } from './nextUp';

jest.mock('react-native-android-widget/src/NativeAndroidWidget', () => ({ default: {} }), {
  virtual: true,
});

const none: WidgetData = {
  dateLabel: 'Wed 23 Dec',
  protein: null,
  water: null,
  dsa: null,
  habits: null,
  gym: null,
  brief: '',
  streak: null,
  deadlines: null,
  score: null,
  heat: null,
  mochi: 'hello',
};
const LONG = 'Submit the operating systems assignment, second draft';
const BRIEF =
  'Workout running. 128 g of protein to go. Two problems, one review. Three tasks due. Four rituals to go.';
const streak = (days: number): WidgetData => ({ ...none, streak: { key: 'habits', days } });
const gym = (session: 'skipped' | 'running' | null | { day: string }): WidgetData => ({
  ...none,
  gym: {
    running: session === 'running',
    week: { done: [true, false, true, false, false, false, false], today: 6, session },
  },
});
const next = (c: Countdown, title = LONG): WidgetData => ({
  ...none,
  deadlines: { next: { id: 'a b&c', title, ...c } },
});
const c = (state: Countdown['state'], days: number, minutes: number | null): Countdown => ({
  state,
  days,
  minutes,
});

const CASES: [WidgetName, number, number, (WidgetData | null)[]][] = [
  ['Brief', 250, 110, [null, none, { ...none, brief: BRIEF }, { ...none, brief: 'All clear.' }]],
  ['Ember', 40, 40, [null, none, ...[0, 1, 5, 12, 20, 47, 365, 1204].map(streak)]],
  ['Ember', 110, 40, [null, none, ...[0, 47, 1204].map(streak)]],
  [
    'GymWeek',
    250,
    40,
    [
      null,
      none,
      ...(['skipped', 'running', null] as const).map(gym),
      ...['Pull', 'Upper body hypertrophy', 'Hyperextensions'].map((day) => gym({ day })),
    ],
  ],
  [
    'NextUp',
    110,
    40,
    [
      null,
      none,
      { ...none, deadlines: { next: null } },
      next(c('upcoming', 2, 3120)),
      next(c('upcoming', 123, 177_900)),
      next(c('today', 0, 320), 'Fees'),
      next(c('today', 0, null)),
      next(c('overdue', 0, 45)),
      next(c('overdue', 40, null)),
    ],
  ],
];

type Ink = { text: string; size: number; x0: number; x1: number; y0: number; y1: number };
type Node = { props: Record<string, unknown> & { children?: Node | Node[] } };
type Style = Record<'marginLeft' | 'marginTop' | 'width' | 'fontSize', number> & {
  fontFamily: string;
  textAlign: string;
};
const TOP: Record<string, number> = { [font.ui]: 1.142, [font.uiBold]: 1.158, [font.dot]: 0.9 };

/** Where the letters of every text land, by the same estimate the layout uses. */
function inks(el: Node, dx = 0, dy = 0, out: Ink[] = []): Ink[] {
  const s = (el.props.style ?? {}) as Style;
  const [x, y] = [dx + (s.marginLeft ?? 0), dy + (s.marginTop ?? 0)];
  if (typeof el.props.text === 'string') {
    const { text } = el.props;
    const face = s.fontFamily === font.uiBold ? 'bold' : 'ui';
    const em = s.fontFamily === font.dot ? text.length * 0.54 : textEm(text, face);
    const w = Math.min(em * s.fontSize, typeof s.width === 'number' ? s.width : Infinity);
    const x0 = s.textAlign === 'center' ? x + (s.width - w) / 2 : x;
    const base = y + TOP[s.fontFamily] * s.fontSize;
    const drop = /[gjpqy,]/.test(text) ? 0.2 : 0;
    const box = { x0, x1: x0 + w, y0: base - 0.7 * s.fontSize, y1: base + drop * s.fontSize };
    out.push({ text, size: s.fontSize, ...box });
  }
  const row = (el.props.style as { flexDirection?: string } | undefined)?.flexDirection === 'row';
  let shift = 0;
  for (const child of [el.props.children ?? []].flat()) {
    const before = out.length;
    inks(child, x + shift, y, out);
    if (row && out.length > before) shift += out[out.length - 1].x1 - out[out.length - 1].x0;
  }
  return out;
}
const shown = (name: WidgetName, data: WidgetData | null, width: number, height: number) =>
  inks(draw(name, { data, c: night, width, height }) as unknown as Node);

describe.each([1, 1.3, 2])('at font scale %s', (fontScale) => {
  beforeAll(() => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(fontScale);
  });
  afterAll(() => jest.restoreAllMocks());

  it.each(CASES)('%s from %i×%i: legible, inside the tile, nothing on top', (name, w, h, data) => {
    const problems: string[] = [];
    for (const d of data)
      for (const kw of [1, 1.3, 2])
        for (const kh of [1, 1.5, 2, 2.75]) {
          const [W, H] = [w * kw, h * kh];
          const all = shown(name, d, W, H);
          all.forEach((a, i) => {
            const where = `${W}×${H} "${a.text}"`;
            if (a.size < 11) problems.push(`${where} is ${a.size} px`);
            if (a.x0 < 0 || a.x1 > W + 0.5 || a.y0 < 0 || a.y1 > H)
              problems.push(`${where} leaves the tile`);
            // the bottom corners are round
            const r = Math.min(22, W / 2, H / 2);
            const inset = r - Math.sqrt(r ** 2 - Math.max(0, a.y1 - (H - r)) ** 2);
            if (a.x0 < inset || a.x1 > W - inset) problems.push(`${where} is cut by a corner`);
            for (const b of all.slice(i + 1))
              if (
                Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 &&
                Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5
              )
                problems.push(`${where} touches "${b.text}"`);
          });
        }
    expect(problems).toEqual([]);
  });

  it('prints the whole Brief at its smallest size', () => {
    const lines = shown('Brief', { ...none, brief: BRIEF }, 250, 110);
    const words = lines.map((l) => l.text).join(' ');
    expect(words.replace(/\u00a0/g, ' ').replace(' .', '.')).toBe(`${BRIEF} Wed 23 Dec`);
    for (const l of lines) expect(textEm(l.text, 'bold') * l.size).toBeLessThanOrEqual(226);
  });
});

it.each([
  [c('upcoming', 2, 3120), '2d 4h', false],
  [c('upcoming', 2, 2 * 1440 + 10), '2d', false],
  [c('upcoming', 3, null), '3d', false],
  [c('upcoming', 1, 1439), '23h 59m', true],
  [c('today', 0, 320), '5h 20m', true],
  [c('today', 0, 60), '1h', true],
  [c('today', 0, 59), 'under 1h', true],
  [c('today', 0, null), 'due today', true],
  [c('overdue', 0, 45), 'late', true],
  [c('overdue', 1, 45), 'late', true],
  [c('overdue', 0, 200), '3h late', true],
  [c('overdue', 2, 3120), '2d late', true],
  [c('overdue', 2, null), '2d late', true],
] as const)('%o reads %s', (countdown, words, urgent) => {
  expect(countdownWords(countdown)).toBe(words);
  expect(isUrgent(countdown)).toBe(urgent);
});

it('opens the task it shows', () => {
  const { props } = draw('NextUp', {
    data: next(c('upcoming', 2, 3120)),
    c: night,
    width: 110,
    height: 40,
  });
  expect(props.clickActionData).toEqual({ uri: 'abhyas://plan/task?id=a%20b%26c' });
  expect(props.accessibilityLabel).toBe(`${LONG}, 2d 4h`);
});
