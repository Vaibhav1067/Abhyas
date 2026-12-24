/**
 * The mark "Raise the bar": the ā of Abhyās, a round a under the bar you keep raising. Numbers on a
 * 256 grid; scripts/make-assets.py draws the icons from the same ones.
 */
export const LOGO = {
  /** the round part of the a: a disc with a hole a little up and to the right */
  disc: { x: 117.65, y: 156, r: 74 },
  hole: { x: 129.65, y: 149, r: 29 },
  stem: { x: 167.35, y: 82, w: 45, h: 148 },
  bar: { x: 43.65, y: 27, w: 168.7, h: 38 },
  /** what it stands on, and its middle */
  foot: 230,
  middle: { x: 128, y: 128.5 },
} as const;
