import { emberStage } from '@/domain/ember';
import { strings } from '@/strings';
import type { ColorTokens } from '@/theme/tokens';

import type { WidgetProps } from '../types';
import { quiet } from './brief';
import {
  capOf,
  clamp,
  dot,
  type El,
  fitText,
  frame,
  number,
  numberBox,
  scaled,
  svg,
  t,
  text,
  textEm,
} from './kit';

/** One flame standing on (0, 0), 1 high and 0.8 wide; its yellow heart is the same shape. */
const FLAME =
  'M0.04-1C0.1-0.76 0.42-0.62 0.42-0.32C0.42-0.12 0.24 0 0.01 0C-0.22 0-0.4-0.12-0.4-0.32C-0.4-0.48-0.3-0.58-0.25-0.72C-0.16-0.68-0.11-0.62-0.09-0.54C0-0.66 0.05-0.82 0.04-1Z';
const GROWTH = [0.54, 0.66, 0.78, 0.9, 1];
/** width of the blaze with its two side tongues, for a height of 1 */
const BLAZE_W = 1.12;

const flame = (x: number, base: number, h: number, color: string, turn = 0) =>
  `<path transform="translate(${x} ${base}) rotate(${turn}) scale(${h})" d="${FLAME}" fill="${color}"/>`;

/** The streak's flame standing on (x, base), `h` high when fully grown; at 0 days just its outline. */
function fire(c: ColorTokens, days: number, x: number, base: number, h: number): string {
  const stage = emberStage(days);
  const tall = h * GROWTH[stage];
  if (days <= 0)
    return `<path transform="translate(${x} ${base}) scale(${tall})" d="${FLAME}" fill="none" stroke="${c.onInkTile}" stroke-opacity="0.6" stroke-width="${1.6 / tall}" stroke-linejoin="round"/>`;
  return [
    stage === 4 && flame(x - h * 0.24, base, h * 0.6, c.lava, -16),
    stage === 4 && flame(x + h * 0.24, base, h * 0.66, c.lava, 16),
    flame(x, base, tall, c.lava),
    stage > 0 && flame(x, base - tall * 0.04, tall * 0.56, c.sticker),
    stage > 2 && flame(x, base - tall * 0.05, tall * 0.28, c.onInkTile),
    stage === 4 && dot(x - h * 0.36, base - h * 0.8, h * 0.035, c.sticker),
    stage === 4 && dot(x + h * 0.32, base - h * 0.9, h * 0.045, c.sticker),
  ]
    .filter(Boolean)
    .join('');
}

/** 1×1 and up: a flame that grows with the streak, its days below it (beside it when wide). */
export function ember(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  const streak = data?.streak;
  const line = data ? t.streakOff : t.open;
  const wide = W >= 90 && W > H * 1.25;
  if (!streak && (wide || Math.min(W, H) >= 100)) return quiet(props, line);

  const name = streak && strings.today.streaks[streak.key];
  const value = streak && String(streak.days);
  const pad = clamp(Math.min(W, H) * 0.1, 4, 14);
  const side = wide ? pad + 6 : pad;

  // the flame's column, and the text's: the same one unless the tile is wide
  const flameW = wide ? Math.min((H - pad * 2) * BLAZE_W, W * 0.36) : W - pad * 2;
  const x = wide ? side + flameW + 8 : W / 2;
  // the round corners cut into a 1×1: this much is left `up` from the bottom edge
  const curve = Math.min(22, W / 2);
  const chord = (up: number) =>
    W - 2 * (curve - Math.sqrt(curve ** 2 - Math.max(0, curve - up) ** 2)) - 2;
  const foot = Math.max(8, pad);
  const w = wide ? W - x - 13 : Math.min(W - pad * 2, chord(foot));

  const size = scaled(clamp(H * 0.1, 11, 15));
  const short = data ? t.offShort : t.openShort;
  const label =
    name && (wide || H >= 80)
      ? [strings.today.streak(name), name].find((s) => textEm(s) * 11 <= w)
      : undefined;
  const labelSize = label ? fitText(label, size, w) : 0;
  const labelH = label ? labelSize * 0.75 + 5 : 0;

  const descent = label ? labelSize * 0.2 : 0;
  const maxW = wide ? w : Math.min(W - pad * 2, chord(foot + descent + labelH));
  const maxH = H * (wide ? 0.4 : 0.26);
  const digits = value ? numberBox(value, maxW, maxH) : null;
  const cap = digits ? capOf(digits) : 8;
  const floor = H - foot - descent - labelH;
  const gap = Math.max(2, H * 0.04);
  const flameH = Math.min(wide ? H - pad * 2 : floor - cap - gap - pad, flameW / BLAZE_W);
  const tall = flameH * GROWTH[emberStage(streak?.days ?? 0)];
  const base = wide ? (H + cap - labelH) / 2 : floor - (floor - cap - gap - pad - tall) / 2;
  const flameBase = wide ? (H + tall) / 2 : base - cap - gap;
  const flameX = wide ? side + flameW / 2 : W / 2;
  const align = wide ? 'left' : 'center';
  const words = { x, w, align } as const;
  const color = streak?.days ? c.streak : c.onInkTile;
  return frame(
    props,
    c.inkTile,
    {
      action: { type: 'open', path: streak ? '/insights' : '/' },
      label: streak && name ? t.streakLabel(name, t.days(streak.days)) : line,
    },
    svg(W, H, fire(c, streak?.days ?? 0, flameX, flameBase, flameH)),
    ...(value && digits?.dot
      ? number({ value, x, base, maxW, maxH, align }, color)
      : [
          text({
            ...words,
            text: value ?? short,
            base,
            size: digits?.size ?? 11,
            color,
            face: digits ? 'bold' : 'ui',
          }),
        ]),
    ...(label
      ? [text({ ...words, text: label, base: base + labelH, size: labelSize, color: c.onInkTile })]
      : []),
  );
}
