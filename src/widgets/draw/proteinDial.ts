import { type Box, levelY, share } from '@/domain/widgets';
import { strings } from '@/strings';

import type { WidgetProps } from '../types';
import {
  button,
  calm,
  clamp,
  dot,
  type El,
  fitText,
  frame,
  isNight,
  number,
  pool,
  scaled,
  split,
  sticker,
  stickerSize,
  svg,
  t,
  text,
} from './kit';

const EDGE = 8;
const GAP = 6;
const STEP = 10;
const GOAL_MET = strings.stickers.goalMet;
/** the second button while there is no favourite food */
const BIG_STEP = 25;

/** 2×2: still lava at today's level, the grams in dots, and two buttons that log protein. */
export function proteinDial(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return calm(props, t.open, c.proteinTile);
  if (!data.protein) return calm(props, t.off(t.protein), c.proteinTile);

  const { goalG, fave } = data.protein;
  const grams = Math.round(data.protein.grams);
  const goal = Math.round(goalG);
  const p = share(data.protein.grams, goalG);
  const met = p >= 1;
  const roomy = H >= 150 && W >= 140;
  const pad = roomy ? 13 : 10;

  const btnH = clamp(H * 0.25, 40, 60);
  const btnY = H - EDGE - btnH;

  // two rising blobs on the right, clear of the number
  const labelBase = pad + scaled(11) * 0.75;
  // a full tile still shows its wave, just under the label
  const top = roomy ? labelBase + 10 : H * 0.1;
  const y = levelY(p, top, btnY);
  const r = clamp(Math.min(W, H) * 0.075, 7, 18);
  const pull = y === null ? 0 : clamp((y - top) * 0.5, 0, r * 1.5);
  const blobs = [
    { x: W * 0.8, r, pull },
    { x: W * 0.52, r: r * 0.6, pull: pull * 0.4 },
  ];
  const lava = pool(c, 'lava', {
    p,
    x0: 0,
    x1: W,
    top,
    empty: btnY,
    bottom: H,
    wave: clamp(H * 0.018, 2, 4),
    blobs,
  });
  const floating = y === null ? '' : rising(W, y, pull, r, c.lava);
  // hot spots deep in the lava
  const glow =
    y === null
      ? ''
      : [
          { x: W * 0.68, y: y + r * 2.6, r: r * 1.15 },
          { x: W * 0.9, y: y + r * 4.6, r: r * 0.7 },
          { x: W * 0.2, y: y + r * 4, r: r * 0.8 },
        ]
          .map((b) => dot(Math.round(b.x), Math.round(b.y), b.r, c.sticker, 0.28))
          .join('');

  const goalText = goal > 0 ? t.ofGrams(goal) : t.noGoal;
  const goalSize = fitText(goalText, scaled(roomy ? 13 : 11), W - pad * 2);
  const goalBase = btnY - (roomy ? 11 : 8);
  const numBase = goalBase - goalSize * 0.75 - 6;
  const numTop = roomy ? labelBase + 8 : pad;
  // as wide as three digits, so the size holds from 9 g to 99 g to 130 g; clear of the blobs
  const room = W - pad * 2 - (roomy ? r * 1.6 : 0);
  const maxW = grams < 1000 ? (room * String(grams).length) / 3 : room;
  const digits = { value: String(grams), x: pad, base: numBase, maxW, maxH: numBase - numTop };

  const words = (ink: string, soft: string) => [
    ...(roomy
      ? [
          text({
            text: t.protein,
            x: pad,
            base: labelBase,
            size: scaled(11),
            color: soft,
            w: W / 2,
          }),
        ]
      : []),
    ...number(digits, ink),
    // in a small tile the sticker takes the goal's place
    ...(met && !roomy
      ? []
      : [
          text({ text: goalText, x: pad, base: goalBase, size: goalSize, color: soft, w: W - pad }),
        ]),
  ];
  const big = clamp(W * 0.075, 12, 17);
  const stuck = met
    ? roomy
      ? sticker(c, GOAL_MET, W - stickerSize(GOAL_MET, big).w - 10, 12, big, 7)
      : sticker(c, GOAL_MET, pad, goalBase - 15, 11.5, -5)
    : [];

  const wide = (W - EDGE * 2 - GAP) / 2;
  const first = fave ? Math.max(40, wide * 0.86) : wide;
  const box = { x: EDGE, y: btnY, w: first, h: btnH };
  const second = { ...box, x: EDGE + first + GAP, w: wide * 2 - first };
  // lifted off the grey tile in Night, where there may be no lava behind it yet
  const soft = isNight(c) ? c.dotOff : c.tile;
  const faveG = fave ? Math.round(fave.grams) : BIG_STEP;

  return frame(
    props,
    c.proteinTile,
    { action: { type: 'open', path: '/fuel' }, label: t.proteinLabel(grams, goal) },
    svg(W, H, lava.svg + floating + glow),
    ...split(W, H, y, words(c.onTile, c.onTile2), words(c.onLava, c.onLava)),
    ...stuck,
    button(
      box,
      c.ink,
      14,
      { action: { type: 'protein', grams: STEP }, label: t.addProteinLabel(STEP) },
      ...caption(box, t.addGrams(STEP), null, c.bg, c.bg),
    ),
    fave
      ? button(
          second,
          soft,
          14,
          {
            action: { type: 'food', foodId: fave.foodId },
            label: t.addFoodLabel(fave.name, faveG),
          },
          ...caption(second, t.addGrams(faveG), fave.name, c.ink, c.ink),
        )
      : button(
          second,
          soft,
          14,
          { action: { type: 'protein', grams: BIG_STEP }, label: t.addProteinLabel(BIG_STEP) },
          ...caption(second, t.addGrams(BIG_STEP), null, c.ink, c.ink),
        ),
  );
}

/** Blobs that have pinched off and float over the surface, where there is still room for them. */
function rising(W: number, y: number, pull: number, r: number, color: string) {
  const big = y - pull - r * 1.5;
  const small = big - r * 1.9;
  return (
    (big > r + 6 ? dot(Math.round(W * 0.8), Math.round(big), r, color) : '') +
    (small > r + 6 ? dot(Math.round(W * 0.87), Math.round(small), r * 0.5, color) : '')
  );
}

/** One or two centred lines in a button. */
function caption(b: Box, main: string, sub: string | null, ink: string, soft: string): El[] {
  const mid = b.w / 2;
  const w = b.w - 6;
  const size = fitText(main, scaled(clamp(b.h * 0.34, 15, 19)), w, 'bold');
  if (!sub)
    return [
      text({
        text: main,
        x: mid,
        base: b.h / 2 + size * 0.34,
        size,
        color: ink,
        face: 'bold',
        align: 'center',
        w,
      }),
    ];
  const small = scaled(11);
  const base = (b.h - (size * 0.68 + small * 0.95)) / 2 + size * 0.66;
  return [
    text({ text: main, x: mid, base, size, color: ink, face: 'bold', align: 'center', w }),
    text({
      text: sub,
      x: mid,
      base: base + small * 1.05,
      size: small,
      color: soft,
      align: 'center',
      w,
    }),
  ];
}
