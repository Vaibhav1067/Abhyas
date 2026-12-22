import type { JSX } from 'react';
import { PixelRatio } from 'react-native';

import { MOCHI_POSES } from '@/domain/mochi';
import { contrastRatio, mix } from '@/theme/color';
import { type ColorTokens, night } from '@/theme/tokens';

import { widgetPalettes } from '../look';
import { HEAT_WEEKS, type HeatLevel, type WidgetData, type WidgetName } from '../types';
import { draw } from './index';

jest.mock('react-native-android-widget/src/NativeAndroidWidget', () => ({ default: {} }), {
  virtual: true,
});

const TODAY = HEAT_WEEKS * 7 - 6;
const data = (p: Partial<WidgetData>): WidgetData => ({
  dateLabel: '',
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
  ...p,
});
const levels = Array.from({ length: HEAT_WEEKS * 7 }, (_, i) =>
  i > TODAY ? null : ((i % 5) as HeatLevel),
);

type Style = Record<'marginLeft' | 'marginTop' | 'width' | 'height' | 'fontSize', number> & {
  color: string;
};
type Drawn = { bg: string; uri: string; svg: string; texts: { text: string; style: Style }[] };

function drawn(name: WidgetName, d: WidgetData, c: ColorTokens, width: number, height: number) {
  const { props } = draw(name, { data: d, c, width, height });
  const kids = [props.children].flat() as JSX.Element[];
  const out: Drawn = {
    // the smoked look at its worst, over a white wallpaper
    bg: c === widgetPalettes.smoked ? mix(night.bg, '#FFFFFF', 0.2) : props.style.backgroundColor,
    uri: props.clickActionData.uri,
    svg: kids.map((k) => k.props.svg ?? '').join(''),
    texts: kids.map((k) => k.props).filter((p) => p.text !== undefined),
  };
  // text at least 11 px and 4.5:1, and inside the widget (the letters, not Android's padding)
  for (const { style: s } of out.texts) {
    expect(s.fontSize).toBeGreaterThanOrEqual(11);
    expect(contrastRatio(s.color, out.bg)).toBeGreaterThanOrEqual(4.5);
    expect(s.marginLeft).toBeGreaterThanOrEqual(0);
    expect(s.marginLeft + s.width).toBeLessThanOrEqual(width + 1);
    expect(s.marginTop + 0.3 * s.fontSize).toBeGreaterThanOrEqual(0);
    expect(s.marginTop + s.height - 0.3 * s.fontSize).toBeLessThanOrEqual(height);
  }
  return out;
}

type Size = [w: number, h: number];
const each = (sizes: Size[], run: (c: ColorTokens, w: number, h: number) => void) => {
  for (const scale of [1, 1.3, 2]) {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(scale);
    for (const c of Object.values(widgetPalettes)) for (const [w, h] of sizes) run(c, w, h);
  }
};
const grid = (...ws: number[]) => ws.flatMap((w) => [110, 176, 220].map((h): Size => [w, h]));

afterEach(() => jest.restoreAllMocks());

it('Moon: the score stays in dots, under the disc', () => {
  each(grid(110, 165, 220), (c, w, h) => {
    for (const score of [0, 7, 62, 100]) {
      const d = drawn('Moon', data({ score }), c, w, h);
      expect(d.uri).toBe('abhyas://insights');
      expect(d.texts.map((x) => x.text)).toEqual([String(score)]);
      const [{ style }] = d.texts;
      expect(style.fontSize).toBeGreaterThanOrEqual(22);
      const [cy, r] = (/cy="([\d.]+)" r="([\d.]+)"/.exec(d.svg) ?? []).slice(1).map(Number);
      expect(cy + r).toBeLessThan(style.marginTop + 0.2 * style.fontSize);
    }
    const [quiet] = drawn('Moon', data({ score: null }), c, w, h).texts;
    expect(quiet.text).not.toMatch(/\d|null/);
  });
});

it('Heatmap: a path per level, no days to come, all inside and clear of the title', () => {
  each(grid(250, 375, 500), (c, w, h) => {
    for (const [source, path] of [
      ['dsa', 'code'],
      ['gym', 'train'],
      ['habits', 'plan/habits'],
    ] as const) {
      const d = drawn('Heatmap', data({ heat: { source, levels, today: TODAY } }), c, w, h);
      expect(d.uri).toBe(`abhyas://${path}`);
      const paths = [...d.svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
      expect(paths).toHaveLength(5 + 1);
      expect(paths.slice(0, 5).join('').match(/M/g)).toHaveLength(TODAY + 1);

      const [{ style: title, text }] = d.texts;
      const right = title.marginLeft + text.length * 0.6 * title.fontSize;
      const bottom = title.marginTop + 1.16 * title.fontSize;
      for (const m of d.svg.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)/g)) {
        const [x, y, side] = m.slice(1).map(Number);
        expect(x + side).toBeLessThanOrEqual(w - 5);
        expect(y + side).toBeLessThanOrEqual(h - 5);
        expect(x > right || y > bottom).toBe(true);
      }
    }
  });
});

it('Mochi: every pose has its words, under it at 2×2 and beside it at 2×1', () => {
  each([...grid(110, 165, 220), [110, 40], [165, 56], [220, 40], [220, 88]], (c, w, h) => {
    for (const mochi of MOCHI_POSES) {
      const d = drawn('Mochi', data({ mochi }), c, w, h);
      expect(d.uri).toBe('abhyas://');
      expect(d.texts).toHaveLength(1);
      const [{ style }] = d.texts;
      const at = /translate\((\S+) (\S+)\) scale\((\S+)\)/.exec(d.svg)?.slice(1) ?? [];
      const [x, y, k] = at.map(Number);
      // the far edge of the box every pose fits in
      if (h < 90) expect(x + 112 * k).toBeLessThanOrEqual(style.marginLeft);
      else expect(y + 108 * k).toBeLessThan(style.marginTop + 0.5 * style.fontSize);
    }
  });
});
