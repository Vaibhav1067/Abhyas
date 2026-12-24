import {
  BlendMode,
  PaintStyle,
  PointMode,
  type SkCanvas,
  type SkColor,
  Skia,
  type SkPath,
  type SkPoint,
  type SkVertices,
  StrokeCap,
  VertexMode,
} from '@shopify/react-native-skia';

import { CAMPS, climbed, climberAt, LEVELS, SHEET, SHEETS, TRAIL, TREES } from '@/domain/mountain';
import type { ColorTokens } from '@/theme/tokens';

/** radians above the horizon the mountain is seen from */
const LOOK = 0.62;
/** Clouds circle it: [height in sheets, distance, speed, start angle, size px] */
const CLOUDS = [
  [6, 1.0, 0.05, 0.5, 13],
  [9, 0.8, 0.075, 2.7, 11],
  [11.5, 0.62, 0.06, 5.4, 8],
];

export type MountainView = {
  /** the middle of the foot, px */
  cx: number;
  cy: number;
  /** px from there to the edge of the foot, about */
  scale: number;
  /** radians it has turned */
  turn: number;
  /** seconds, for the flag and the clouds */
  time: number;
  /** 0–1 of the way up */
  p: number;
  /** 0–1: the sheets rise out of the page one after another */
  grown: number;
};

function blend(k: number, a: SkColor, b: SkColor): SkColor {
  'worklet';
  if (k <= 0) return a;
  if (k >= 1) return b;
  return Float32Array.of(
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
    1,
  );
}

export function mountainColors(c: ColorTokens) {
  const of = (color: string) => Skia.Color(color);
  /** a paper's face, its lit side, its shaded side */
  const faces = (face: string, shade: string) => [
    of(face),
    blend(0.6, of(face), of(shade)),
    of(shade),
  ];
  return {
    rock: faces(c.rock, c.rockShade),
    moss: faces(c.dsa, c.mossShade),
    tree: [of(c.tree), blend(0.3, of(c.tree), of(c.onSticker))],
    tent: [of(c.tent), blend(0.25, of(c.tent), of(c.onSticker)), of(c.onSticker)],
    cloud: [of(c.rock), of(c.contour)],
    ahead: blend(0.25, of(c.trail), of(c.rock)),
    walked: of(c.onSticker),
    climber: of(c.alert),
    ring: of(c.map),
    pole: of(c.trail),
  };
}

/** Every sheet's face and outline, cut once: turning the mountain only changes the matrix. */
export function cutSheets(): { faces: SkVertices[]; rims: SkPath[] } {
  const faces: SkVertices[] = [];
  const rims: SkPath[] = [];
  for (const level of LEVELS) {
    const points: SkPoint[] = [];
    const rim = Skia.PathBuilder.Make();
    for (const { x, z, xs, zs, clear } of level) {
      const n = xs.length;
      for (let j = 0; j < n; j++) {
        const m = (j + 1) % n;
        points.push({ x, y: z }, { x: xs[j], y: zs[j] }, { x: xs[m], y: zs[m] });
        if (!clear[j]) continue;
        if (j === 0 || !clear[j - 1]) rim.moveTo(xs[j], zs[j]);
        rim.lineTo(xs[m], zs[m]);
      }
    }
    faces.push(Skia.MakeVertices(VertexMode.Triangles, points));
    rims.push(rim.detach());
  }
  return { faces, rims };
}

/**
 * One frame, painted from the ground up so each sheet covers what is behind it. Triangles, circles
 * and hairlines only: large outlines would be painted on the CPU, too slow to spin.
 */
export function drawMountain(
  canvas: SkCanvas,
  { faces, rims }: ReturnType<typeof cutSheets>,
  { cx, cy, scale, turn, time, p, grown }: MountainView,
  c: ReturnType<typeof mountainColors>,
) {
  'worklet';
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const flat = Math.sin(LOOK) * scale;
  const wall = SHEET * Math.cos(LOOK) * scale;
  /** the flag, the climber and the clouds come last */
  const settled = Math.max(0, grown * 6 - 5);

  const sx = (x: number, z: number) => cx + (x * cos + z * sin) * scale;
  /** how near it is: + in front of the middle */
  const near = (x: number, z: number) => z * cos - x * sin;
  /** a point of the trail on screen */
  const spot = (j: number) => ({
    x: sx(TRAIL.xs[j], TRAIL.zs[j]),
    y: cy + near(TRAIL.xs[j], TRAIL.zs[j]) * flat - (TRAIL.ys[j] / SHEET) * wall,
  });

  const fill = Skia.Paint();
  fill.setAntiAlias(true);
  const line = Skia.Paint();
  line.setAntiAlias(true);
  line.setStyle(PaintStyle.Stroke);
  const dots = Skia.Paint();
  dots.setAntiAlias(true);
  dots.setStyle(PaintStyle.Stroke);
  dots.setStrokeCap(StrokeCap.Round);

  const cut = (mode: VertexMode, points: SkPoint[], color: SkColor) => {
    if (!points.length) return;
    fill.setColor(color);
    canvas.drawVertices(Skia.MakeVertices(mode, points), BlendMode.SrcOver, fill);
  };
  const beads = (points: SkPoint[], width: number, color: SkColor) => {
    if (!points.length) return;
    dots.setStrokeWidth(width);
    dots.setColor(color);
    canvas.drawPoints(PointMode.Points, points, dots);
  };
  /** Until `restore`, what is drawn lies flat like a sheet, `up` px above the ground. */
  const lay = (up: number, aside: number) => {
    canvas.save();
    canvas.concat([
      cos * scale,
      sin * scale,
      cx + aside,
      -sin * flat,
      cos * flat,
      cy - up,
      0,
      0,
      1,
    ]);
  };

  /** Cones folded from paper on one level: the left half lit, the right half in the shade. */
  const trees = (level: number, front: boolean, k: number) => {
    if (k <= 0) return;
    const lit: SkPoint[] = [];
    const dark: SkPoint[] = [];
    for (const t of TREES[level] ?? []) {
      const d = near(t.x, t.z);
      const up = Math.min(1, (k - t.from) * 6);
      if (d > 0 !== front || up <= 0) continue;
      const x = sx(t.x, t.z);
      const y = cy + d * flat - level * wall;
      const h = t.size * scale * up;
      const tip = { x, y: y - h };
      const foot = { x, y: y + h * 0.13 };
      lit.push(tip, { x: x - h * 0.36, y }, foot);
      dark.push(tip, foot, { x: x + h * 0.36, y });
    }
    cut(VertexMode.Triangles, lit, c.tree[0]);
    cut(VertexMode.Triangles, dark, c.tree[1]);
  };

  const tents = (sheet: number, front: boolean) => {
    for (const camp of CAMPS) {
      const j = Math.round(climberAt(TRAIL, camp));
      if (TRAIL.on[j] !== sheet || near(TRAIL.xs[j], TRAIL.zs[j]) > 0 !== front) continue;
      const { x, y } = spot(j);
      const tip = { x, y: y - 14 };
      const corner = { x: x + 8, y: y + 2 };
      cut(VertexMode.Triangles, [tip, { x: x - 10, y }, corner], c.tent[0]);
      cut(VertexMode.Triangles, [tip, corner, { x: x + 14, y: y - 4 }], c.tent[1]);
      cut(
        VertexMode.Triangles,
        [
          { x, y: y - 9 },
          { x: x - 4, y: y + 0.6 },
          { x: x + 3, y: y + 1.4 },
        ],
        c.tent[2],
      );
    }
  };

  const at = climberAt(TRAIL, p);
  const j0 = Math.min(TRAIL.xs.length - 2, Math.floor(at));
  const climberInFront = near(TRAIL.xs[j0], TRAIL.zs[j0]) > -0.05;
  const climber = () => {
    const [a, b] = [spot(j0), spot(j0 + 1)];
    const x = a.x + (b.x - a.x) * (at - j0);
    const y = a.y + (b.y - a.y) * (at - j0) - 6;
    fill.setColor(c.ring);
    canvas.drawCircle(x, y, 11 * settled, fill);
    fill.setColor(c.climber);
    canvas.drawCircle(x, y, 7.5 * settled, fill);
  };

  const clouds = (sheet: number, front: boolean) => {
    for (const [level, far, speed, start, px] of CLOUDS) {
      const a = start + time * speed - turn;
      if (Math.sin(a) > 0 !== front || (!front && Math.floor(level) !== sheet)) continue;
      const size = px * settled;
      const x = cx + Math.cos(a) * far * scale;
      const y = cy + Math.sin(a) * far * flat - level * wall;
      // the outline is the same cloud a little fatter, underneath
      for (let o = settled; o >= 0; o -= settled || 1) {
        fill.setColor(c.cloud[o > 0 ? 1 : 0]);
        canvas.drawCircle(x - size * 0.95, y - size * 0.1, size * 0.62 + o, fill);
        canvas.drawCircle(x, y - size * 0.45, size + o, fill);
        canvas.drawCircle(x + size * 1.05, y - size * 0.05, size * 0.7 + o, fill);
        const r = size * 0.45 + o;
        const box = Skia.XYWHRect(
          x - size * 1.7 - o,
          y - size * 0.3 - o,
          size * 3.6 + o * 2,
          r * 2,
        );
        canvas.drawRRect(Skia.RRectXY(box, r, r), fill);
      }
    }
  };

  trees(0, false, grown);
  for (let i = 0; i < SHEETS; i++) {
    // each sheet waits for the one below it
    const late = 1 - Math.max(0, Math.min(1, (grown * (SHEETS + 4) - i) / 5));
    if (late === 1) return;
    const up = 1 - late * late * late;
    const k = climbed(i, p);
    const [top, side, shade] = [0, 1, 2].map((q) => blend(k, c.rock[q], c.moss[q]));
    const y0 = i * wall;
    const y1 = (i + up) * wall;

    if (i > 0) {
      // its shadow on the sheet below
      lay(y0 - 1, 4);
      fill.setColor(blend(climbed(i - 1, p), c.rock[1], c.moss[1]));
      canvas.drawVertices(faces[i], BlendMode.SrcOver, fill);
      canvas.restore();
    }
    line.setColor(shade);
    lay(y0, 0);
    canvas.drawPath(rims[i], line);
    canvas.restore();

    const lit: SkPoint[] = [];
    const dark: SkPoint[] = [];
    for (const { xs, zs, open } of LEVELS[i]) {
      let last: SkPoint[] | null = null;
      let x = sx(xs[0], zs[0]);
      let y = cy + near(xs[0], zs[0]) * flat;
      for (let j = 0; j < xs.length; j++) {
        const m = (j + 1) % xs.length;
        const nx = sx(xs[m], zs[m]);
        const ny = cy + near(xs[m], zs[m]) * flat;
        // cut clockwise as you see it: a side that faces you runs right to left
        if (open[j] && nx < x) {
          const strip = ny - y > (x - nx) * 0.12 ? dark : lit;
          if (strip !== last) {
            const corner = { x, y: y - y1 };
            // two empty triangles carry the strip over to its next stretch
            if (strip.length) strip.push(strip[strip.length - 1], corner);
            strip.push(corner, { x, y: y - y0 });
          }
          strip.push({ x: nx, y: ny - y1 }, { x: nx, y: ny - y0 });
          last = strip;
        } else last = null;
        x = nx;
        y = ny;
      }
    }
    cut(VertexMode.TriangleStrip, lit, side);
    cut(VertexMode.TriangleStrip, dark, shade);

    // the trail: steps up the side first, so the sheet itself hides the ones at the back
    const steps: SkPoint[][] = [[], []];
    const path: SkPoint[][] = [[], []];
    const [from, to] = TRAIL.spans[i];
    for (let j = from; j <= to && late === 0; j++) {
      const onSide = TRAIL.ys[j] < (i + 1) * SHEET - 1e-6;
      (onSide ? steps : path)[j <= at ? 1 : 0].push(spot(j));
    }
    const bead = blend(k, c.ahead, c.walked);
    beads(steps[0], 2.6, bead);
    beads(steps[1], 4.4, c.walked);

    lay(y1, 0);
    fill.setColor(top);
    canvas.drawVertices(faces[i], BlendMode.SrcOver, fill);
    canvas.drawPath(rims[i], line);
    canvas.restore();
    beads(path[0], 2.6, bead);
    beads(path[1], 4.4, c.walked);

    // what stands in front of this sheet stands on the one below
    trees(i, true, i > 0 ? climbed(i - 1, p) : 0);
    tents(i - 1, true);
    trees(i + 1, false, k);
    if (late === 0) tents(i, false);
    if (!climberInFront && TRAIL.on[j0] === i) climber();
    clouds(i, false);
  }
  trees(0, true, grown);

  const fy = cy - SHEETS * wall;
  const pole = 27 * settled;
  line.setColor(c.pole);
  line.setStrokeWidth(2.5);
  canvas.drawLine(cx, fy, cx, fy - pole, line);
  const wave = (i: number) => Math.sin(time * 5 - i * 0.8) * i * 0.28;
  const flag: SkPoint[] = [];
  for (let i = 0; i <= 8; i++) {
    const x = cx + 1 + i * 2.5 * settled;
    const y = fy - pole + wave(i) * settled;
    flag.push({ x, y: y + i * 0.75 * settled }, { x, y: y + (13 - i * 0.75) * settled });
  }
  cut(VertexMode.TriangleStrip, flag, c.climber);

  clouds(-1, true);
  if (climberInFront) climber();
}
