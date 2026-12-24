import {
  PaintStyle,
  PointMode,
  type SkCanvas,
  type SkColor,
  Skia,
  StrokeCap,
} from '@shopify/react-native-skia';

import type { ColorTokens } from '@/theme/tokens';

import { BLEED, type Surface, surfaceY } from './liquid';
import {
  calmAt,
  fallTime,
  flow,
  grainsAt,
  heapAt,
  scoopPose,
  type Serving,
  type Spot,
} from './powder';

/** The scoop in design px, seen from the side and a little from above; its lip is at 0, 0. */
const MOUTH = 46;
const DEPTH = 38;
const RIM = 5.6;
/** radians: past level, so the last of it slides out */
const TIPPED = 1.92;
/** px of heap over the rim when it arrives */
const HEAPED = 15;
/** px the heap on the surface is high, and how far its foot is under */
const HEAP = 24;
const HEAP_FOOT = 5;

export function powderColors(c: ColorTokens) {
  return {
    scoop: Skia.Color(c.scoop),
    shade: Skia.Color(c.scoopShade),
    light: Skia.Color(c.powderLight),
    mid: Skia.Color(c.powder),
    dark: Skia.Color(c.powderShade),
  };
}

/** Everything with an outline, built once and moved about by the matrix. */
export function scoopShapes() {
  const cup = Skia.PathBuilder.Make()
    .moveTo(0, 0)
    .lineTo(4.6, DEPTH - 9)
    .quadTo(5.8, DEPTH - 1.4, 13, DEPTH - 0.4)
    .quadTo(MOUTH / 2, DEPTH + 1.6, MOUTH - 13, DEPTH - 0.4)
    .quadTo(MOUTH - 5.8, DEPTH - 1.4, MOUTH - 4.6, DEPTH - 9)
    .lineTo(MOUTH, 0)
    .close()
    .detach();
  const side = Skia.PathBuilder.Make()
    .moveTo(MOUTH, 0)
    .lineTo(MOUTH - 4.6, DEPTH - 9)
    .quadTo(MOUTH - 5.8, DEPTH - 1.4, MOUTH - 13, DEPTH - 0.4)
    .quadTo(MOUTH - 17, DEPTH + 0.2, MOUTH - 20, DEPTH + 0.4)
    .quadTo(MOUTH - 12, DEPTH - 10, MOUTH - 11, 0)
    .close()
    .detach();
  const handle = Skia.PathBuilder.Make()
    .moveTo(MOUTH - 3, -2.6)
    .lineTo(MOUTH + 70, -1.4)
    .quadTo(MOUTH + 76, -1.2, MOUTH + 76, 3.4)
    .quadTo(MOUTH + 76, 8, MOUTH + 70, 8)
    .lineTo(MOUTH + 14, 8)
    .quadTo(MOUTH + 3, 8.6, MOUTH - 2.4, 18)
    .close()
    .detach();
  // the heap over the rim, and the one on the surface: 1 wide to each side, 1 high
  const heap = Skia.PathBuilder.Make()
    .moveTo(-1, 0)
    .cubicTo(-0.72, -0.12, -0.42, -1, 0, -1)
    .cubicTo(0.42, -1, 0.72, -0.12, 1, 0)
    .quadTo(0, 0.5, -1, 0)
    .close()
    .detach();
  return { cup, side, handle, heap };
}
export type ScoopShapes = ReturnType<typeof scoopShapes>;

export type PowderScene = {
  serving: Serving;
  t: number;
  surface: Surface;
  /** tile size */
  w: number;
  h: number;
};

/** Where the scoop is, in canvas px. */
function place({ serving, t, surface, w, h }: PowderScene) {
  'worklet';
  // a taller tile holds a bigger scoop
  const k = Math.min(1.3, w / 188) * (1 + 0.22 * Math.min(1, Math.max(0, (h - 176) / 184)));
  const pose = scoopPose(serving, t);
  // it keeps clear of the liquid, and climbs with it
  const y = Math.min(BLEED + 62 * k, Math.max(BLEED + 10, surface.base - 36 * k));
  const held = BLEED + w * 0.43;
  const over = surface.x0 + 8 * k;
  return {
    k,
    pose,
    y: y + pose.shake * -3.4 * k,
    x: held + (over - held) * pose.tip + (1 - pose.slide) * (BLEED + w - held + 12),
    angle: -TIPPED * pose.tip + 0.05 * (1 - pose.slide) + pose.shake * 0.13,
    /** where the powder leaves: steady while it is shaken */
    lip: { x: over, y },
  };
}

/** What the powder does to the liquid: stirs it, pushes it down (px), keeps its blobs away. */
export function powderPress(scene: PowderScene) {
  'worklet';
  const { k, lip } = place(scene);
  const fall = fallTime(scene.surface.base - lip.y);
  return {
    stir: 0.45 * flow(scene.serving, scene.t - fall),
    dip: 7 * k * heapAt(scene.serving, scene.t, fall),
    calm: calmAt(scene.serving, scene.t),
  };
}

function brush() {
  'worklet';
  const fill = Skia.Paint();
  fill.setAntiAlias(true);
  const dots = Skia.Paint();
  dots.setAntiAlias(true);
  dots.setStyle(PaintStyle.Stroke);
  dots.setStrokeCap(StrokeCap.Round);
  return { fill, dots };
}

/** The heap on the surface and its dust. Drawn behind the liquid, so that the heap sinks into it. */
export function drawHeap(
  canvas: SkCanvas,
  { heap }: ScoopShapes,
  scene: PowderScene,
  c: ReturnType<typeof powderColors>,
) {
  'worklet';
  const { serving, t, surface } = scene;
  const { k, lip } = place(scene);
  const fall = fallTime(surface.base - lip.y);
  const { fill, dots } = brush();
  const x = surface.x0;

  const dust = flow(serving, t - fall - 0.05);
  if (dust > 0) {
    const puff: Spot[] = [];
    for (let i = 0; i < 7; i++) {
      const age = (t * 1.7 + i * 0.39) % 1;
      const way = i % 2 ? 1 : -1;
      puff.push({
        x: x + way * (12 + 26 * age) * k,
        y: surface.base - (2 + (10 + 3 * i) * age) * k,
      });
    }
    // three thin layers: soft at the edge without a blur
    dots.setColor(c.dark);
    dots.setAlphaf(0.055 * dust);
    for (const wide of [26, 18, 10]) {
      dots.setStrokeWidth(wide * k);
      canvas.drawPoints(PointMode.Points, puff, dots);
    }
  }

  const size = heapAt(serving, t, fall);
  if (size <= 0.02) return;
  canvas.save();
  canvas.translate(x, surfaceY(x, surface) + HEAP_FOOT * k);
  canvas.scale((22 + 10 * size) * k, HEAP * k * size);
  fill.setColor(c.dark);
  canvas.drawPath(heap, fill);
  canvas.translate(-0.07, 0.1);
  canvas.scale(0.93, 1);
  fill.setColor(c.mid);
  canvas.drawPath(heap, fill);
  canvas.restore();
}

/** The scoop, what falls out of it, and the grains going under. Over the liquid. */
export function drawScoop(
  canvas: SkCanvas,
  { cup, side, handle, heap }: ScoopShapes,
  scene: PowderScene,
  c: ReturnType<typeof powderColors>,
) {
  'worklet';
  const { serving, t, surface, h } = scene;
  const { k, pose, x, y, angle, lip } = place(scene);
  const { fill, dots } = brush();
  const beads = (points: Spot[], width: number, color: SkColor, alpha = 1) => {
    if (!points.length) return;
    dots.setStrokeWidth(width * k);
    dots.setColor(color);
    dots.setAlphaf(alpha);
    canvas.drawPoints(PointMode.Points, points, dots);
  };

  const size = heapAt(serving, t, fallTime(surface.base - lip.y));
  const g = grainsAt(serving, t, lip, surface, k, BLEED + h - lip.y, {
    x: surface.x0,
    high: Math.max(0, HEAP * size - HEAP_FOOT) * k,
    wide: 24 * k,
  });
  g.under.forEach((points, i) => beads(points, 2.9 - 0.5 * i, c.mid, 0.8 - 0.25 * i));

  if (pose.slide > 0) {
    canvas.save();
    canvas.translate(x, y);
    canvas.rotate((angle * 180) / Math.PI, 0, 0);
    canvas.scale(k, k);
    fill.setColor(c.scoop);
    canvas.drawPath(handle, fill);
    canvas.drawPath(cup, fill);
    fill.setColor(c.shade);
    canvas.drawPath(side, fill);
    canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(MOUTH + 12, 1.4, 52, 3.4), 1.7, 1.7), fill);
    fill.setColor(c.scoop);
    canvas.drawOval(Skia.XYWHRect(-1.6, -RIM, MOUTH + 3.2, RIM * 2), fill);
    fill.setColor(c.shade);
    canvas.drawOval(Skia.XYWHRect(1, -RIM + 1.7, MOUTH - 2, RIM * 2 - 3.4), fill);
    // what is left lies against the lip
    const left = pose.full;
    if (left > 0) {
      fill.setColor(c.mid);
      const wide = (MOUTH - 2) * (0.3 + 0.7 * left);
      canvas.drawOval(Skia.XYWHRect(1, -RIM + 1.7, wide, RIM * 2 - 3.4), fill);
      const high = HEAPED * left * (1 - 0.75 * pose.tip);
      canvas.translate(1 + wide / 2, 1);
      canvas.scale(wide / 2, high);
      fill.setColor(c.dark);
      canvas.drawPath(heap, fill);
      canvas.translate(-0.08, 0.1);
      canvas.scale(0.9, 1);
      fill.setColor(c.mid);
      canvas.drawPath(heap, fill);
    }
    canvas.restore();
  }

  if (g.core.length) {
    // a haze that holds the stream together where it gets thin
    dots.setStrokeWidth(5.6 * k);
    dots.setColor(c.mid);
    dots.setAlphaf(0.4);
    canvas.drawPoints(PointMode.Lines, g.core, dots);
    dots.setStrokeWidth(2.7 * k);
    dots.setAlphaf(1);
    canvas.drawPoints(PointMode.Lines, g.core, dots);
  }
  beads(g.dark, 2.1, c.dark);
  beads(g.mid, 2.3, c.mid);
  beads(g.light, 2, c.light);
}
