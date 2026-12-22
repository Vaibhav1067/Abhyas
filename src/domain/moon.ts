/** The Day Score as a moon: how much of the disc is lit is the score. Pure geometry, no React. */

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The lit part of a waxing moon as an SVG path: the right rim, closed by the terminator, which is
 * half an ellipse. With a half-width of r·(1 − 2·lit) the area is exactly `lit` (0–1) of the disc.
 * Empty for a new moon.
 */
export function moonPath(cx: number, cy: number, r: number, lit: number): string {
  if (lit <= 0) return '';
  const a = r1(r * Math.abs(1 - 2 * Math.min(1, lit)));
  // round first: a radius even a little over half the chord makes SVG shift the whole arc sideways
  const [x, y, rim] = [r1(cx), r1(cy), r1(r)];
  const [top, bottom] = [r1(y - rim), r1(y + rim)];
  const side = lit > 0.5 ? 1 : 0;
  return `M${x} ${top}A${rim} ${rim} 0 0 1 ${x} ${bottom}A${a} ${rim} 0 0 ${side} ${x} ${top}Z`;
}
