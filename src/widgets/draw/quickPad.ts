import { type Box, padCells } from '@/domain/widgets';
import { bento } from '@/theme/tokens';

import type { WidgetAction, WidgetProps } from '../types';
import { button, calm, clamp, type El, fitText, frame, pool, scaled, svg, t, text } from './kit';

const GRAMS = 10;
const ML = 250;
const GAP = 6;
/** digit height, em */
const CAP = 0.7;

type Pad = {
  main: string;
  sub: string;
  label: string;
  action: WidgetAction;
  bg: string;
  /** main, sub */
  ink: [string, string];
  liquid?: 'lava' | 'water';
};

/** 2×2: one coloured tile per module, each a single tap. The liquids are for
 * colour (the level lives in Protein and Glass), so the words never cross a surface. */
export function quickPad(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return calm(props, t.open);

  const { protein, water, dsa, gym } = data;
  const tile: Pad['ink'] = [c.onTile, c.onTile2];
  const pads: Pad[] = [];
  if (protein)
    pads.push({
      main: t.addGrams(GRAMS),
      sub: t.protein.toLowerCase(),
      label: t.addProteinLabel(GRAMS),
      action: { type: 'protein', grams: GRAMS },
      bg: c.proteinTile,
      ink: [c.onLava, c.onLava],
      liquid: 'lava',
    });
  if (water)
    pads.push({
      main: t.addMl(ML),
      sub: t.water.toLowerCase(),
      label: t.addWaterLabel(ML, ''),
      action: { type: 'water', ml: ML },
      bg: c.waterTile,
      ink: [c.onWater, c.onWater],
      liquid: 'water',
    });
  if (dsa)
    pads.push({
      main: t.log,
      sub: t.problem,
      label: t.logLabel,
      action: { type: 'open', path: '/code/log' },
      bg: c.dsaTile,
      ink: tile,
    });
  if (gym)
    pads.push({
      main: gym.running ? t.resume : t.start,
      sub: t.workout,
      label: t.workoutLabel(gym.running),
      action: { type: 'open', path: '/train' },
      bg: c.sessionTile,
      ink: [c.onSession, c.onSession2],
    });
  if (!pads.length) return calm(props, t.open);

  const box = { x: GAP, y: GAP, w: W - GAP * 2, h: H - GAP * 2 };
  const cells = padCells(pads.length, box, GAP);
  return frame(
    props,
    c.bg,
    { action: { type: 'open', path: '/' }, label: t.open },
    ...pads.map((pad, i) => one(props, pad, cells[i])),
  );
}

function one({ c }: WidgetProps, pad: Pad, b: Box): El {
  const edge = clamp(Math.min(b.w, b.h) * 0.13, 5, 12);
  const w = b.w - edge * 2;
  const subSize = fitText(pad.sub, scaled(clamp(b.h * 0.17, 11, 13)), w);
  const base = b.h - edge - subSize * 0.2;
  const mainBase = base - subSize - 1;
  // the words always sit under the surface: a short tile shrinks the verb, never crosses the wave
  const wave = clamp(b.h * 0.03, 1.5, 3);
  const surface = Math.max(b.h * 0.1, wave + 3);
  const room = mainBase - (surface + wave * 1.45 + 4);
  const mainSize = Math.min(
    fitText(pad.main, scaled(clamp(b.h * 0.28, 15, 24)), w, 'bold'),
    room / CAP,
  );
  const box = { p: 1, x0: 0, x1: b.w, top: surface, empty: b.h, bottom: b.h, wave };
  return button(
    b,
    pad.bg,
    bento.radius - GAP,
    { action: pad.action, label: pad.label },
    ...(pad.liquid ? [svg(b.w, b.h, pool(c, pad.liquid, box).svg)] : []),
    text({
      text: pad.main,
      x: edge,
      base: mainBase,
      size: mainSize,
      color: pad.ink[0],
      face: 'bold',
      w: b.w - edge,
    }),
    text({ text: pad.sub, x: edge, base, size: subSize, color: pad.ink[1], w: b.w - edge }),
  );
}
