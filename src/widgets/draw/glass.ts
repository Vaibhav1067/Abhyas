import { formatQty } from '@/domain/fuel';
import { litres, share } from '@/domain/widgets';

import type { WidgetProps } from '../types';
import {
  calm,
  capOf,
  clamp,
  type El,
  fitText,
  frame,
  number,
  numberBox,
  pool,
  scaled,
  svg,
  t,
  text,
} from './kit';

const ML = 250;

/** 1×2: a slim glass at today's level. The whole widget is the button that adds a glass. */
export function glass(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return calm(props, t.open, c.waterTile);
  if (!data.water) return calm(props, t.off(t.water), c.waterTile);

  const { ml, goalMl } = data.water;
  const value = litres(ml);
  const goal = goalMl > 0 ? formatQty(goalMl / 1000) : null;
  const pad = clamp(H * 0.07, 9, 14);
  const [maxW, maxH] = [W - 8, clamp(H * 0.16, 16, 30)];
  const cap = capOf(numberBox(value, maxW, maxH));

  const roomy = W >= 60 && H >= 150;
  const goalText = roomy && goal ? t.of(`${goal} L`) : null;
  const goalSize = goalText ? fitText(goalText, scaled(11), W - 10) : 0;
  const add = W >= 60 ? t.addMl(ML) : t.add(ML);
  const addSize = fitText(add, scaled(W >= 60 ? 13 : 11), W - 8, 'bold');
  const addBase = H - pad;

  // the glass: slightly tapered, its rim open
  const top = pad + cap + goalSize * 1.4 + clamp(H * 0.05, 6, 12);
  const bottom = addBase - addSize * 0.7 - clamp(H * 0.04, 5, 9);
  const rim = Math.min(W - 14, (bottom - top) * 0.72);
  const foot = rim * 0.78;
  const cx = W / 2;
  const r = clamp(foot * 0.16, 3, 8);
  const [l, rr, fl, fr] = [cx - rim / 2, cx + rim / 2, cx - foot / 2, cx + foot / 2];
  const shape = `M${l} ${top}L${fl} ${bottom - r}Q${fl} ${bottom} ${fl + r} ${bottom}L${fr - r} ${bottom}Q${fr} ${bottom} ${fr} ${bottom - r}L${rr} ${top}`;
  const water = pool(c, 'water', {
    p: share(ml, goalMl),
    x0: l,
    x1: rr,
    top: top + (bottom - top) * 0.1,
    empty: bottom,
    bottom,
    wave: 1.6,
  });

  return frame(
    props,
    c.waterTile,
    {
      action: { type: 'water', ml: ML },
      label: t.addWaterLabel(ML, t.waterLabel(value, goal)),
    },
    svg(
      W,
      H,
      `<defs><clipPath id="g"><path d="${shape}Z"/></clipPath></defs>` +
        `<path d="${shape}Z" fill="${c.onTile}" fill-opacity="0.07"/>` +
        `<g clip-path="url(#g)">${water.svg}</g>` +
        `<path d="${shape}" fill="none" stroke="${c.onTile}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
    ...number({ value, x: cx, base: pad + cap, maxW, maxH, align: 'center' }, c.onTile),
    ...(goalText
      ? [
          text({
            text: goalText,
            x: cx,
            base: pad + cap + goalSize * 1.2,
            size: goalSize,
            color: c.onTile2,
            align: 'center',
            w: W - 4,
          }),
        ]
      : []),
    text({
      text: add,
      x: cx,
      base: addBase,
      size: addSize,
      color: c.onTile,
      face: 'bold',
      align: 'center',
      w: W - 4,
    }),
  );
}
