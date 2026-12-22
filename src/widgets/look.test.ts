import { contrastRatio, mix } from '@/theme/color';
import { type ColorTokens, night } from '@/theme/tokens';

import { renderLook, widgetPalettes } from './look';

jest.mock('./draw', () => ({ draw: jest.fn((name, props) => ({ name, ...props })) }));

const { smoked } = widgetPalettes;

/** What the eye sees of an rgba() colour on a wallpaper. */
function over(color: string, wallpaper: string): string {
  const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(color);
  if (!m) return color;
  const hex = m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0'));
  return mix(wallpaper, `#${hex.join('')}`, Number(m[4]));
}

const PAIRS: [keyof ColorTokens, keyof ColorTokens][] = [
  ['ink', 'bg'],
  ['ink2', 'bg'],
  ['ink', 'tile'],
  ['ink2', 'tile'],
  ['alertText', 'tile'],
  ['onTile', 'proteinTile'],
  ['onTile2', 'proteinTile'],
  ['onTile', 'dsaTile'],
  ['onTile2', 'dsaTile'],
  ['onTile', 'waterTile'],
  ['onTile2', 'waterTile'],
  ['onTile', 'habitTile'],
  ['onTile2', 'habitTile'],
  ['onInkTile', 'inkTile'],
  ['onSession', 'sessionTile'],
  ['onSession2', 'sessionTile'],
];

it.each(['#FFFFFF', '#808080', '#000000'])('smoked text reads on a %s wallpaper', (wallpaper) => {
  for (const [text, tile] of PAIRS) {
    const ratio = contrastRatio(smoked[text], over(smoked[tile], wallpaper));
    expect([text, tile, ratio >= 4.5]).toEqual([text, tile, true]);
  }
  // the big number and the red marks
  expect(contrastRatio(smoked.streak, over(smoked.inkTile, wallpaper))).toBeGreaterThanOrEqual(3);
});

it('draws the look asked for; the app look follows the theme', () => {
  const look = (l: Parameters<typeof renderLook>[2], theme: Parameters<typeof renderLook>[3]) =>
    renderLook('Glass', null, l, theme, 70, 160);
  expect(look('smoked', 'paper')).toMatchObject({ name: 'Glass', c: smoked, width: 70 });
  expect(look('paper', 'night')).toMatchObject({ c: widgetPalettes.paper });
  expect(look('app', 'night')).toMatchObject({ c: night });
  expect(look('app', 'system')).toMatchObject({
    light: { c: widgetPalettes.paper },
    dark: { c: night },
  });
});
