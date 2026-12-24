/** Letter widths of Bricolage Grotesque 800, in ems, from the font file. */
const WIDTHS: [letters: string, em: number][] = [
  [' ', 0.22],
  ['lij', 0.29],
  ['1-/', 0.36],
  ['ft', 0.41],
  ['r', 0.45],
  ['m', 0.96],
  ['w', 0.88],
  ['&', 0.75],
];
/** the widest of the rest is 0.67; letters the font doesn't have can be wider still */
const LETTER = 0.66;
const FOREIGN = 0.9;
/** the letters are set this much closer, in ems */
const TIGHT = 0.05;
/** still a poster, and two words of a long name still show */
const MIN = 34;

const em = (ch: string) =>
  WIDTHS.find(([letters]) => letters.includes(ch))?.[1] ?? (ch > 'ɏ' ? FOREIGN : LETTER);

/** The largest font size at which `text` (lower-case) fits `width` on one line, from 34 to `max`. */
export function posterSize(text: string, width: number, max: number): number {
  const ems = [...text].reduce((sum, ch) => sum + em(ch) - TIGHT, 0);
  return Math.round(Math.min(max, Math.max(MIN, width / Math.max(ems, 1))));
}
