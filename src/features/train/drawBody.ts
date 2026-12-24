import {
  PaintStyle,
  PointMode,
  type SkCanvas,
  type SkPaint,
  Skia,
  type SkPoint,
  StrokeCap,
  TileMode,
} from '@shopify/react-native-skia';

import { type BodyDots, HEART, SKIN } from '@/domain/body';
import type { ColorTokens } from '@/theme/tokens';

/** heat steps a dot can have: skin, then warm to white-hot */
const HEATS = 6;
/** dot sizes, from the shaded side to the lit one */
const SIZES = 4;
const WIDTHS = [0.34, 0.5, 0.68, 0.86];
/** how far from the heart (units) its beat is still felt */
const REACH = 90;
/** steps of the shimmer in a warm muscle */
const HAZE = 32;
/** the ring it stands on: dots, and how flat it looks from here */
const STAND = { dots: 40, r: 25, flat: 0.17, below: 2.2 };

export type BodyPaints = {
  /** by heat, then size */
  dots: SkPaint[];
  picked: SkPaint[];
  heart: SkPaint;
  halo: SkPaint;
  stand: SkPaint[];
};

function mix(a: string, b: string, t: number): Float32Array {
  const [x, y] = [Skia.Color(a), Skia.Color(b)];
  return Float32Array.from(x, (v, i) => v + (y[i] - v) * t);
}

/** `pitch` = px between two dots. */
export function bodyPaints(c: ColorTokens, pitch: number): BodyPaints {
  const dot = (color: Float32Array, width: number) => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setStyle(PaintStyle.Stroke);
    p.setStrokeCap(StrokeCap.Round);
    p.setColor(color);
    p.setStrokeWidth(width * pitch);
    return p;
  };
  const warm = [
    mix(c.unlit, c.fire, 0.55),
    mix(c.unlit, c.fire, 0.85),
    mix(c.fire, c.sticker, 0.12),
    mix(c.fire, c.sticker, 0.5),
    mix(c.fire, c.sticker, 0.95),
  ];
  const halo = Skia.Paint();
  halo.setAntiAlias(true);
  const glow = (alpha: number) => {
    const color = Skia.Color(c.fire);
    return Float32Array.from([color[0], color[1], color[2], alpha]);
  };
  halo.setShader(
    Skia.Shader.MakeRadialGradient(
      { x: 0, y: 0 },
      1,
      [glow(0.5), glow(0.22), glow(0)],
      [0, 0.45, 1],
      TileMode.Clamp,
    ),
  );
  return {
    dots: [
      // the skin is lit too: the shaded side sinks into the tile
      ...WIDTHS.map((w, i) => dot(mix(c.inkTile, c.onInkTile, 0.26 + 0.11 * i), w)),
      ...warm.flatMap((color) => WIDTHS.map((w) => dot(color, w))),
    ],
    picked: WIDTHS.map((w) => dot(mix(c.onInkTile, c.onInkTile, 0), w)),
    heart: dot(mix(c.fire, c.fire, 0), 1),
    halo,
    stand: [0.16, 0.34].map((t) => dot(mix(c.inkTile, c.onInkTile, t), 0.5)),
  };
}

export type BodyView = {
  /** middle of the figure and its top, px */
  cx: number;
  top: number;
  /** px per unit of the figure */
  scale: number;
  /** radians it has turned */
  turn: number;
  time: number;
  /** 0–1 of it is there, built up from the feet */
  grown: number;
  /** 0–1 per muscle */
  heat: number[];
  /** muscle to point out, −1 for none */
  picked: number;
};

/**
 * Draws the figure on its stand: warm muscles glow, a pulse runs out from the heart. Runs for some
 * two thousand dots every frame on the UI thread: whatever dots share is worked out before them, and
 * nothing is destructured per dot (Hermes runs that as an iterator).
 */
export function drawBody(canvas: SkCanvas, d: BodyDots, view: BodyView, paints: BodyPaints): void {
  'worklet';
  const { cx, top, scale, turn, time, grown, heat, picked } = view;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const { slices, x, z, nx, nz, shade, far, muscle } = d;
  const pitch = (100 * scale) / d.rows;

  // two beats close together, then a rest: each runs outwards from the heart
  const beat = (time * 1.05) % 1;
  const [b1, b2] = [beat * REACH, (beat - 0.17) * REACH];
  const thump = Math.exp(-beat * 9) + (beat > 0.17 ? 0.7 * Math.exp(-(beat - 0.17) * 9) : 0);
  const pulse: number[] = [];
  for (let k = 0; k < REACH; k++) {
    const ring = Math.exp(-(((k - b1) / 5) ** 2)) + 0.6 * Math.exp(-(((k - b2) / 5) ** 2));
    pulse.push(0.5 + 2.4 * ring * Math.exp(-k / 40));
  }
  const haze: number[] = [];
  for (let k = 0; k < HAZE; k++) haze.push(Math.sin(time * 1.7 + (k / HAZE) * 2 * Math.PI));
  // light from the left and the front, on the turned normals
  const [front, side] = [3.6 * (0.6 * cos - 0.5 * sin), -3.6 * (0.6 * sin + 0.5 * cos)];

  const lit: SkPoint[][] = [];
  for (let i = 0; i < HEATS * SIZES; i++) lit.push([]);
  const chosen: SkPoint[][] = [];
  for (let i = 0; i < SIZES; i++) chosen.push([]);
  const heart: SkPoint[] = [];

  const behind: SkPoint[] = [];
  const before: SkPoint[] = [];
  for (let i = 0; i < STAND.dots; i++) {
    const a = (i / STAND.dots) * 2 * Math.PI + turn;
    const deep = Math.cos(a);
    (deep > 0 ? before : behind).push({
      x: cx + Math.sin(a) * STAND.r * scale,
      y: top + (98 + STAND.below + deep * STAND.r * STAND.flat) * scale,
    });
  }
  canvas.drawPoints(PointMode.Points, behind, paints.stand[0]);

  for (const g of d.glows) {
    // a muscle that goes all the way round glows from every side, a flat one only from its own
    const faces = g.nz * cos - g.nx * sin + 1 - Math.hypot(g.nx, g.nz);
    const alpha = heat[g.muscle] * Math.min(1, faces) * grown;
    if (alpha < 0.05) continue;
    canvas.save();
    canvas.translate(cx + (g.at.x * cos + g.at.z * sin) * scale, top + (100 - g.at.y) * scale);
    canvas.scale(
      12 + 2.3 * scale * Math.hypot(g.spread.x * cos, g.spread.z * sin),
      12 + 2.3 * scale * g.spread.y,
    );
    paints.halo.setAlphaf(alpha);
    canvas.drawCircle(0, 0, 1, paints.halo);
    canvas.restore();
  }

  const from = (1 - grown) * d.rows;
  // the parts of a row that are hidden behind a limb nearer to the eye
  const [lo, hi] = [
    [0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0],
  ];
  for (const s of slices) {
    const { row, beside, to } = s;
    if (row < from) continue;
    const y = top + (row + 0.5) * pitch;
    // the rows just arriving are bright
    const fresh = grown < 1 && row < from + 3 ? 2.4 : 0;
    const depth = s.z * cos - s.x * sin;
    let covers = 0;
    for (let k = 0; k < beside.length; k++) {
      const o = slices[beside[k]];
      if (o.z * cos - o.x * sin <= depth) continue;
      const mid = o.x * cos + o.z * sin;
      const half = Math.hypot(o.rx * cos, o.rz * sin);
      lo[covers] = mid - half;
      hi[covers] = mid + half;
      covers++;
    }
    for (let i = s.from; i < to; i++) {
      const ax = nx[i];
      const az = nz[i];
      if (az * cos - ax * sin < 0.06) continue;
      const across = x[i] * cos + z[i] * sin;
      if (covers) {
        let k = 0;
        while (k < covers && (across <= lo[k] || across >= hi[k])) k++;
        if (k < covers) continue;
      }
      const p = { x: cx + across * scale, y };
      const m = muscle[i];
      if (m === HEART) {
        heart.push(p);
        continue;
      }
      const v = az * front + ax * side + 3.6 * shade[i] + pulse[far[i]] + fresh;
      const size = v < 1 ? 0 : v < 2 ? 1 : v < 3 ? 2 : 3;
      const h = m === SKIN ? 0 : heat[m];
      if (m === picked && m !== SKIN) chosen[size].push(p);
      else if (h < 0.06) lit[size].push(p);
      else {
        // the glow wanders through a warm muscle
        const step = h * (4 + 0.9 * haze[(i * 12 + row * 3) % HAZE]) - 0.1;
        const level = step < 1 ? 1 : step < 2 ? 2 : step < 3 ? 3 : step < 4 ? 4 : 5;
        lit[level * SIZES + size].push(p);
      }
    }
  }
  for (let i = 0; i < lit.length; i++) {
    if (lit[i].length) canvas.drawPoints(PointMode.Points, lit[i], paints.dots[i]);
  }
  for (let i = 0; i < SIZES; i++) {
    if (chosen[i].length) canvas.drawPoints(PointMode.Points, chosen[i], paints.picked[i]);
  }
  if (heart.length) {
    paints.heart.setStrokeWidth(pitch * (0.55 + 0.6 * thump));
    canvas.drawPoints(PointMode.Points, heart, paints.heart);
  }
  canvas.drawPoints(PointMode.Points, before, paints.stand[1]);
}
