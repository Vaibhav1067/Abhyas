import { moonPath } from '@/domain/moon';
import { strings } from '@/strings';

import type { WidgetProps } from '../types';
import {
  calm,
  clamp,
  dot,
  type El,
  fitText,
  frame,
  isNight,
  number,
  scaled,
  svg,
  t,
  text,
} from './kit';

/** x, y and radius, as fractions of the moon's radius */
const CRATERS = [
  [0.34, -0.42, 0.2],
  [0.48, 0.3, 0.26],
  [-0.3, -0.12, 0.3],
  [-0.12, 0.6, 0.14],
];

/** 2×2: the Day Score as a moon, new at 0 and full at 100. */
export function moon(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return calm(props, t.open);

  const { score } = data;
  const pad = clamp(Math.min(W, H) * 0.09, 10, 18);
  const gap = clamp(H * 0.07, 8, 14);
  const word = fitText(t.quietDay, scaled(13), W - pad * 2);
  // never under 22 px of Doto
  const cap = score === null ? word * 0.75 : clamp(H * 0.15, 16, 30);
  const d = Math.min(W - pad * 2, H - pad * 2 - gap - cap);
  const top = (H - d - gap - cap) / 2;
  const [cx, cy, r] = [W / 2, top + d / 2, d / 2];
  const base = top + d + gap + cap;
  const light = isNight(c) ? c.onInkTile : c.sticker;

  return frame(
    props,
    c.inkTile,
    {
      action: { type: 'open', path: '/insights' },
      label: score === null ? t.quietDay : strings.today.dayScoreLabel(score),
    },
    svg(
      W,
      H,
      dot(cx, cy, r, c.onInkTile, 0.16) +
        `<path d="${moonPath(cx, cy, r, (score ?? 0) / 100)}" fill="${light}"/>` +
        CRATERS.map(([x, y, s]) => dot(cx + x * r, cy + y * r, s * r, c.onSticker, 0.16)).join(''),
    ),
    ...(score === null
      ? [
          text({
            text: t.quietDay,
            x: cx,
            base,
            size: word,
            color: c.onInkTile,
            align: 'center',
            w: W - 8,
          }),
        ]
      : number(
          { value: String(score), x: cx, base, maxW: W - pad * 2, maxH: cap, align: 'center' },
          c.onInkTile,
        )),
  );
}
