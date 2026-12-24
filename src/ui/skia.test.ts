/**
 * Draws the live visuals for real, with Skia as WebAssembly: component tests fake the canvas, so
 * only this notices a shader that no longer compiles or a shape that cuts a hole into another.
 */
import type { SkCanvas } from '@shopify/react-native-skia';

import { bodyDots } from '@/domain/body';
import { fireHeat } from '@/domain/ember';
import { climberAt, TRAIL } from '@/domain/mountain';
import { BODY_MUSCLES } from '@/domain/muscles';
import { FIRE } from '@/features/today/fireShader';
import { SKY } from '@/features/today/skyShader';
import { bodyPaints, drawBody } from '@/features/train/drawBody';
import { night, paper } from '@/theme/tokens';

import { cutSheets, drawMountain, mountainColors } from './drawMountain';
import { drawHeap, drawScoop, powderColors, scoopShapes } from './drawPowder';
import { addBody, addStream, type Surface, surfaceY } from './liquid';
import { pourMore, settledAt } from './powder';

type Api = typeof import('@shopify/react-native-skia').Skia;
let mockSkia: Api;

jest.mock('@shopify/react-native-skia', () => ({
  __esModule: true,
  ...jest.requireActual('@shopify/react-native-skia/lib/commonjs/skia/types'),
  Skia: new Proxy({}, { get: (_t, key, skia) => mockApi(key as keyof Api, skia) }),
}));

/** On a phone `Skia.Color` only works called on `Skia`; passed on by itself it crashes the app. */
function mockApi(key: keyof Api, skia: unknown) {
  const member: unknown = mockSkia[key];
  if (typeof member !== 'function') return member;
  return function (this: unknown, ...args: unknown[]) {
    if (this !== skia) throw new Error(`Skia.${key} was called without Skia`);
    return Reflect.apply(member, mockSkia, args);
  };
}

beforeAll(async () => {
  const load = jest.requireActual('canvaskit-wasm/bin/full/canvaskit');
  const { JsiSkApi } = jest.requireActual('@shopify/react-native-skia/lib/commonjs/skia/web');
  mockSkia = JsiSkApi(await load());
}, 30_000);

/** Draws on a transparent canvas; returns the colour [r, g, b, a] at a pixel. */
function draw(w: number, h: number, paint: (canvas: SkCanvas) => void) {
  const surface = mockSkia.Surface.Make(w, h);
  if (!surface) throw new Error('no surface');
  paint(surface.getCanvas());
  surface.flush();
  const px = surface.makeImageSnapshot().readPixels();
  if (!px) throw new Error('no pixels');
  return (x: number, y: number) => {
    const i = (Math.round(y) * w + Math.round(x)) * 4;
    return [px[i], px[i + 1], px[i + 2], px[i + 3]];
  };
}

/** How many pixels of an area pass. */
function count(
  at: (x: number, y: number) => number[],
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  passes: (color: number[]) => boolean,
) {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (passes(at(x, y))) n++;
  return n;
}
const drawn = ([, , , a]: number[]) => a > 20;

it('compiles the sky', () => {
  expect(mockSkia.RuntimeEffect.Make(SKY)).not.toBeNull();
});

describe('the fire', () => {
  const [w, h] = [188, 84];
  const label = [126, 27] as const;
  const burn = (days: number, time: number, flare = 0) => {
    const effect = mockSkia.RuntimeEffect.Make(FIRE);
    if (!effect) throw new Error('the shader does not compile');
    const of = (color: string) => Array.from(mockSkia.Color(color));
    const values: Record<string, number[]> = {
      size: [w, h],
      time: [time],
      heat: [fireHeat(days)],
      flare: [flare],
      label: [...label],
      cTip: of(paper.lava),
      cBody: of(paper.fire),
      cCore: of(paper.sticker),
      cOff: of(paper.unlit),
    };
    const names = Array.from({ length: effect.getUniformCount() }, (_, i) =>
      effect.getUniformName(i),
    );
    const paint = mockSkia.Paint();
    paint.setShader(effect.makeShader(names.flatMap((n) => values[n])));
    return draw(w, h, (canvas) => canvas.drawPaint(paint));
  };
  const alight = ([r, , b, a]: number[]) => a > 60 && r > 120 && b < r - 60;

  it('grows with the streak', () => {
    const size = (days: number) =>
      [3, 4.3, 5.9].reduce((n, t) => n + count(burn(days, t), [0, 0, w, h], alight), 0);
    const sizes = [0, 5, 14, 30].map(size);
    expect(sizes[0]).toBeGreaterThan(0);
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
  });

  it.each([3, 5.5, 8.25, 11])('never burns behind the label (at %s s)', (time) => {
    for (const flare of [0, 1]) {
      expect(count(burn(200, time, flare), [0, 0, label[0], label[1]], alight)).toBe(0);
    }
  });
});

it('pours a stream that joins the liquid, without a hole where they meet', () => {
  const [W, H] = [236, 224];
  const s: Surface = { time: 1.3, base: 150, lean: 0, W, stir: 0, x0: 150 };
  const at = draw(W, H, (canvas) => {
    const b = mockSkia.PathBuilder.Make();
    addBody(b, s, H);
    addStream(b, s, 0.5, 18);
    const paint = mockSkia.Paint();
    paint.setColor(mockSkia.Color('#FF5A1F'));
    canvas.drawPath(b.detach(), paint);
  });
  for (let y = 4; y < H; y += 2) expect(drawn(at(s.x0, y))).toBe(true);
  expect(drawn(at(20, surfaceY(20, s) - 6))).toBe(false);
});

it.each([
  ['Paper', paper, 176],
  ['Night', night, 360],
])('pours powder from a scoop, clear of the label (%s)', (_name, theme, h) => {
  const w = 188;
  const { serving } = pourMore(null, 0, 0.2);
  const s: Surface = { time: 1, base: 24 + h * 0.7, lean: 0, W: w + 48, stir: 0, x0: 148 };
  const shapes = scoopShapes();
  const colors = powderColors(theme);
  const at = (t: number) =>
    draw(w + 48, h + 48, (canvas) => {
      const scene = { serving, t, surface: s, w, h };
      drawHeap(canvas, shapes, scene, colors);
      drawScoop(canvas, shapes, scene, colors);
    });
  const label = [24, 24, 24 + 72, 24 + 30] as const;
  const stream = [130, 95, 170, Math.floor(s.base)] as const;
  for (let t = 0; t < settledAt(serving); t += 0.1) {
    expect(count(at(t), label, drawn)).toBe(0);
  }
  const scoop = [24, 24, 24 + w, 24 + h] as const;
  expect(count(at(0.25), scoop, drawn)).toBeGreaterThan(1500);
  expect(count(at(0.25), stream, drawn)).toBeLessThan(count(at(0.9), stream, drawn));
  expect(count(at(settledAt(serving)), [0, 0, w + 48, h + 48], drawn)).toBe(0);
});

it.each([
  ['Paper', paper],
  ['Night', night],
])('draws the mountain and the body from every side (%s)', (_name, theme) => {
  const colors = mountainColors(theme);
  const sheets = cutSheets();
  const body = bodyDots(58, BODY_MUSCLES);
  const paints = bodyPaints(theme, 4);
  const heat = BODY_MUSCLES.map((m) => (m === 'back' ? 1 : 0));
  const warm = ([r, , b, a]: number[]) => a > 60 && r > 150 && b < 110;
  for (let i = 0; i < 6; i++) {
    const turn = (i / 6) * 2 * Math.PI;
    const p = climberAt(TRAIL, i / 5) / TRAIL.xs.length;
    const mountain = draw(380, 420, (canvas) =>
      drawMountain(
        canvas,
        sheets,
        { cx: 190, cy: 210, scale: 190, turn, time: i, p, grown: 1 },
        colors,
      ),
    );
    expect(count(mountain, [0, 0, 380, 420], drawn)).toBeGreaterThan(20_000);
    const view = { cx: 82, top: 9, scale: 2.37, turn, time: i, grown: 1, heat, picked: -1 };
    const figure = draw(164, 268, (canvas) => drawBody(canvas, body, view, paints));
    expect(count(figure, [0, 0, 164, 268], drawn)).toBeGreaterThan(3000);
    // a trained back shows from behind, not from the front (below the heart, which is always red)
    const waist = [60, 84, 104, 125] as const;
    if (i === 0) expect(count(figure, waist, warm)).toBe(0);
    if (i === 3) expect(count(figure, waist, warm)).toBeGreaterThan(200);
  }
});
