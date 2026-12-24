import { contrastRatio, mix } from './color';
import { type ColorTokens, palettes, type ThemeName } from './tokens';

type Key = keyof ColorTokens;
const BODY = 4.5; // WCAG AA, normal text
const LARGE = 3; // WCAG AA, large text (≥ 22 px Doto / 24 px) and icons/graphics

/**
 * Every foreground/background pairing the UI actually uses for text or icons, in both themes.
 * If a component starts putting a token on a new surface, add the pair here.
 * Not covered on purpose: `accent` (the decorative full stop of a headline, not information).
 */
const pairs: { fg: Key; bg: Key[]; min: number; why: string }[] = [
  { fg: 'ink', bg: ['bg', 'tile', 'tileHi', 'map'], min: BODY, why: 'primary text' },
  { fg: 'ink2', bg: ['bg', 'tile', 'tileHi', 'map'], min: BODY, why: 'secondary text, labels' },
  { fg: 'alertText', bg: ['bg', 'tile'], min: BODY, why: 'small overdue text' },
  {
    fg: 'onTile',
    bg: ['proteinTile', 'dsaTile', 'waterTile', 'habitTile', 'tile'],
    min: BODY,
    why: 'text on module tiles',
  },
  {
    fg: 'onTile2',
    bg: ['proteinTile', 'dsaTile', 'waterTile', 'habitTile', 'tile'],
    min: BODY,
    why: 'labels on module tiles',
  },
  { fg: 'onInkTile', bg: ['inkTile'], min: BODY, why: 'text on the dark tile' },
  { fg: 'onSession', bg: ['sessionTile'], min: BODY, why: 'session verb' },
  { fg: 'onSession2', bg: ['sessionTile'], min: BODY, why: 'session meta label' },
  { fg: 'onSticker', bg: ['sticker'], min: BODY, why: 'paper sticker text' },
  { fg: 'onCutout', bg: ['cutout'], min: BODY, why: 'cut-out sticker caps (11 px)' },
  { fg: 'onCta', bg: ['cta'], min: BODY, why: 'verb on the CTA button, arrow in the circle' },
  { fg: 'onBar', bg: ['bar'], min: LARGE, why: 'active tab icon' },
  { fg: 'onBar2', bg: ['bar'], min: LARGE, why: 'inactive tab icons' },
  { fg: 'streak', bg: ['inkTile'], min: BODY, why: 'Undo (17 px), Doto streak number' },
  { fg: 'alert', bg: ['inkTile'], min: LARGE, why: 'live dot on the focus tile' },
  { fg: 'accent', bg: ['tile'], min: LARGE, why: 'Day Score dots' },
  { fg: 'ink2', bg: ['dotOff'], min: LARGE, why: 'thumb of an off toggle, icon on a marble' },
  {
    fg: 'onSticker',
    bg: ['habit', 'dsa', 'session', 'waterSurface', 'lava', 'sticker'],
    min: LARGE,
    why: 'icon on the marble of a done habit',
  },
  { fg: 'habitTile', bg: ['onTile'], min: LARGE, why: 'tick of the habit of the week' },
  { fg: 'alert', bg: ['bg', 'tile', 'map'], min: LARGE, why: 'live dot, climber, red dots' },
  { fg: 'onTile', bg: ['lava'], min: LARGE, why: 'rest digits crossing the surface' },
  { fg: 'onLava', bg: ['lava'], min: BODY, why: 'number + unit sitting in the lava' },
  {
    fg: 'onWater',
    bg: ['water', 'waterSheen'],
    min: BODY,
    why: 'number + unit sitting in the water',
  },
  { fg: 'scoop', bg: ['proteinTile', 'powder'], min: 2, why: 'the scoop, full, over its tile' },
  { fg: 'powder', bg: ['lava'], min: 2, why: 'powder landing in the lava' },
  { fg: 'onReceipt', bg: ['receipt'], min: BODY, why: 'receipt text' },
  { fg: 'onReceipt2', bg: ['receipt'], min: BODY, why: 'receipt labels' },
  { fg: 'bg', bg: ['ink'], min: BODY, why: 'verb on the ink tile button, active tab puck' },
  { fg: 'ink', bg: ['bg'], min: LARGE, why: 'active tab icon on the Paper puck' },
  { fg: 'trail', bg: ['map'], min: LARGE, why: 'summit trail' },
  {
    fg: 'ink',
    bg: ['dotOff'],
    min: BODY,
    why: 'partly done calendar day, lit dot beside an unlit one',
  },
];

/** rgba() tokens laid over the background: composite before measuring. */
function opaque(c: ColorTokens, key: Key): string {
  const v = c[key];
  const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(v);
  if (!m) return v;
  const hex = `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
  return mix(c.bg, hex, Number(m[4]));
}

describe.each(Object.keys(palettes) as ThemeName[])('%s theme contrast', (name) => {
  const c = palettes[name];
  for (const { fg, bg, min, why } of pairs) {
    for (const b of bg) {
      it(`${fg} on ${b} ≥ ${min} (${why})`, () => {
        expect(contrastRatio(opaque(c, fg), opaque(c, b))).toBeGreaterThanOrEqual(min);
      });
    }
  }
});

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
  });
});
