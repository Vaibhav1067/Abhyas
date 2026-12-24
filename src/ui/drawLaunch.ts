import { BlendMode, PaintStyle, type SkCanvas, Skia } from '@shopify/react-native-skia';

import type { LaunchFrame } from '@/domain/launch';

import { LOGO } from './logo';

/** the mark's height as a share of the screen's width */
const SHARE = 0.52;
const TALL = LOGO.foot - LOGO.bar.y;
const GAP = LOGO.stem.y - LOGO.bar.y - LOGO.bar.h;

export function launchPaints(colors: { plate: string; a: string; bar: string }) {
  const of = (color: string) => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setStyle(PaintStyle.Fill);
    p.setColor(Skia.Color(color));
    return p;
  };
  const hole = of('black');
  hole.setBlendMode(BlendMode.Clear);
  return { plate: of(colors.plate), a: of(colors.a), bar: of(colors.bar), hole };
}
export type LaunchPaints = ReturnType<typeof launchPaints>;

/** How much bigger the mark has to get until its hole, in the middle, covers the screen. */
export const launchReach = (w: number, h: number) =>
  (1.05 * Math.hypot(w, h)) / 2 / ((LOGO.hole.r * SHARE * w) / TALL);

/** One moment of the start: the plate, the mark on it, and a hole through both onto the app. */
export function drawLaunch(
  canvas: SkCanvas,
  w: number,
  h: number,
  f: LaunchFrame,
  paints: LaunchPaints,
): void {
  'worklet';
  const unit = (SHARE * w) / TALL;
  const { disc, hole, stem, bar, foot, middle } = LOGO;
  canvas.drawRect({ x: 0, y: 0, width: w, height: h }, paints.plate);
  canvas.save();
  // it grows around its hole, which moves to the middle of the screen
  const stays = (1 - f.through) * (1 - f.through);
  canvas.translate(
    w / 2 + (hole.x - middle.x) * unit * stays,
    h / 2 + (hole.y - middle.y) * unit * stays,
  );
  canvas.scale(unit * f.zoom, unit * f.zoom);
  canvas.translate(-hole.x, -hole.y);
  /** from its place to just above the screen */
  const away = h / 2 / unit + TALL;
  const squeezed = (foot - stem.y) * (1 - f.sy);
  const y = bar.y + squeezed + f.barFall * away + f.lies * GAP;
  canvas.drawRect({ x: bar.x, y, width: bar.w, height: bar.h }, paints.bar);
  canvas.save();
  canvas.translate(middle.x, foot + f.fall * away);
  canvas.scale(f.sx, f.sy);
  canvas.translate(-middle.x, -foot);
  canvas.drawCircle(disc.x, disc.y, disc.r, paints.a);
  canvas.drawRect({ x: stem.x, y: stem.y, width: stem.w, height: stem.h }, paints.a);
  if (f.iris < 1) canvas.drawCircle(hole.x, hole.y, hole.r, paints.plate);
  if (f.iris > 0) canvas.drawCircle(hole.x, hole.y, hole.r * f.iris, paints.hole);
  canvas.restore();
  canvas.restore();
}
