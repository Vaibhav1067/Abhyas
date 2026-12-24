import { BlurStyle, PaintStyle, type SkCanvas, Skia, TileMode } from '@shopify/react-native-skia';

import type { ColorTokens } from '@/theme/tokens';

/** The thickest the roll gets; it is drawn at this size and pressed flatter while it is young. */
export const ROLL_R = 19;
/** the roll sticks out of the page by this much on both sides, and the canvas by as much again */
export const ROLL_OUT = 5;
export const ROLL_PAD = 12;
/** the middle of the roll in its canvas, and how tall that canvas is */
export const ROLL_MID = 34;
export const ROLL_HEIGHT = 104;

/** half the width of the oval you see at an end of the roll */
const CAP = 6.5;
const WINDINGS = 3;
const SHADOW = ROLL_HEIGHT - ROLL_MID;

/**
 * The curled-up part of a page, lying across a page of `width`: a paper cylinder lit from above, its
 * open end on the right, and the shade it throws on the pages above and below. Drawn once; the view
 * around it moves.
 */
export function drawRoll(canvas: SkCanvas, width: number, c: ColorTokens) {
  const left = ROLL_PAD - ROLL_OUT + CAP;
  const right = ROLL_PAD + width + ROLL_OUT - CAP;
  const top = ROLL_MID - ROLL_R;
  const bottom = ROLL_MID + ROLL_R;
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  const down = (from: number, to: number, colors: string[], stops: number[]) =>
    paint.setShader(
      Skia.Shader.MakeLinearGradient(
        { x: 0, y: from },
        { x: 0, y: to },
        colors.map((color) => Skia.Color(color)),
        stops,
        TileMode.Clamp,
      ),
    );

  // on the page it uncovers: dark where the roll nearly touches it, gone a thumb's width down
  down(
    ROLL_MID,
    ROLL_MID + SHADOW,
    ['rgba(0,0,0,0.34)', 'rgba(0,0,0,0.3)', 'rgba(0,0,0,0.1)', 'rgba(0,0,0,0)'],
    [0, 0.26, 0.55, 1],
  );
  // soft at the sides, and inside them: the tilt must not lay it beside the page's straight edge
  paint.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 5, true));
  canvas.drawRect(Skia.XYWHRect(ROLL_PAD + 8, ROLL_MID, width - 16, SHADOW), paint);
  // on the page it still belongs to
  down(top - 14, ROLL_MID, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.18)'], [0, 1]);
  canvas.drawRect(Skia.XYWHRect(ROLL_PAD + 6, top - 14, width - 12, 14 + ROLL_R), paint);
  paint.setMaskFilter(null);

  // the outside: light falls on it from above, and a little comes back from the page below
  down(
    top,
    bottom,
    [c.rollShade, c.roll, c.rollLight, c.roll, c.rollShade, c.rollDark, c.rollShade],
    [0, 0.1, 0.27, 0.47, 0.74, 0.92, 1],
  );
  const body = Skia.PathBuilder.Make();
  body.addRect(Skia.XYWHRect(left, top, right - left, ROLL_R * 2));
  body.addOval(Skia.XYWHRect(left - CAP, top, CAP * 2, ROLL_R * 2));
  canvas.drawPath(body.detach(), paint);

  // the open end: the sheet wound up in itself
  const end = Skia.XYWHRect(right - CAP, top, CAP * 2, ROLL_R * 2);
  down(top, bottom, [c.roll, c.rollShade, c.rollDark], [0, 0.55, 1]);
  canvas.drawOval(end, paint);
  paint.setShader(null);
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeWidth(1);
  paint.setColor(Skia.Color(c.rollEdge));
  const spiral = Skia.PathBuilder.Make();
  const steps = WINDINGS * 24;
  for (let i = 0; i <= steps; i++) {
    const a = (i / 24) * 2 * Math.PI;
    const k = 1 - (0.78 * i) / steps;
    const x = right + Math.cos(a - 1) * CAP * k;
    const y = ROLL_MID + Math.sin(a - 1) * ROLL_R * k;
    if (i) spiral.lineTo(x, y);
    else spiral.moveTo(x, y);
  }
  canvas.drawPath(spiral.detach(), paint);
}
