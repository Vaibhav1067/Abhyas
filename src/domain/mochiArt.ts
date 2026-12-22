/**
 * Mochi in every pose, as SVG in the 120-unit box of scripts/make-assets.py: one drawing for the app
 * and the widgets. The body never changes, only the face and the props (DESIGN.md, "Mascot").
 */
import { type ColorTokens, paper } from '@/theme/tokens';

import type { MochiPose } from './mochi';

/** What every pose fits in: the blob is x 30–90, y 26–98, and hats and arms reach out to here. */
export const MOCHI_BOX = { x: 8, y: 4, size: 104 };

type Colours = Pick<ColorTokens, 'lava' | 'sticker' | 'onSticker' | 'ink2'>;

export function mochiSvg(pose: MochiPose, c: Colours): string {
  const ink = c.onSticker;
  const line = (d: string, color: string, width: number) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  // light fill, ink edge: one of the two shows on any background, cream, black or see-through
  const prop = (d: string, fill: string) =>
    `<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>`;
  const circle = (x: number, y: number, r: number, fill: string) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const rect = (x: number, y: number, w: number, h: number, rx: number, fill = ink) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"/>`;

  const blob =
    `<path fill="${c.lava}" d="M30 62C30 38 46 26 60 26C74 26 90 38 90 62C90 80 78 90 60 90C42 90 30 80 30 62Z"/>` +
    `<path fill="${c.lava}" d="M65 86C65 95 69 98 71.5 98C75 98 78 94 77 83Z"/>` +
    [42, 78]
      .map(
        (x) =>
          `<ellipse cx="${x}" cy="68" rx="5" ry="3" fill="${paper.habit}" fill-opacity="0.9"/>`,
      )
      .join('');
  const body = blob + circle(72, 104, 2.8, c.lava);
  const shut = (x: number) => rect(x - 1, 57, 9, 3.5, 1.5);
  const open = (x: number) => rect(x, 52, 7, 10, 2);
  const eyes = open(46) + open(67);
  const smile = line('M55 70Q60 75 65 70', ink, 3);
  const grin = `<path d="M52 68H68C68 75 65 79 60 79C55 79 52 75 52 68Z" fill="${ink}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>`;
  const hands = (y: number, x0: number, x1: number) =>
    circle(x0, y, 5.5, c.lava) + circle(x1, y, 5.5, c.lava);
  const zed = (x: number, y: number, s: number) =>
    line(`M${x} ${y}h${s}l${-s} ${s}h${s}`, c.ink2, 3.5);
  const star = (x: number, y: number, r: number) => {
    const q = r * 0.28;
    return prop(
      `M${x} ${y - r}L${x + q} ${y - q}L${x + r} ${y}L${x + q} ${y + q}L${x} ${y + r}L${x - q} ${y + q}L${x - r} ${y}L${x - q} ${y - q}Z`,
      c.sticker,
    );
  };

  switch (pose) {
    case 'hello':
      return body + eyes + smile;
    case 'sleepy':
      return body + shut(46) + open(67) + rect(56, 69, 8, 7, 3.5) + zed(93, 22, 10);
    case 'blanket':
      return (
        body +
        shut(46) +
        shut(67) +
        smile +
        prop('M24 82C34 76 46 79 60 79C74 79 86 76 96 82L101 106H19Z', paper.habit) +
        line('M23.5 89C36 84 47 87 60 87C73 87 84 84 96.5 89', paper.bg, 4) +
        zed(91, 30, 10) +
        zed(102, 13, 7)
      );
    case 'bowl':
      // no falling droplet: it would peep out from under the bowl
      return (
        blob +
        eyes +
        smile +
        prop('M42 86C43 77 52 76 60 76C68 76 77 77 78 86Z', c.sticker) +
        prop('M36 85H84C84 97 74 105 60 105C46 105 36 97 36 85Z', paper.bg) +
        hands(93, 35, 85)
      );
    case 'laptop':
      return (
        body +
        eyes +
        smile +
        prop('M41 78H79V101H41Z', paper.bg) +
        prop('M34 100H86V106H34Z', paper.bg) +
        rect(56.5, 86, 7, 7, 1.5) +
        hands(96, 36, 84)
      );
    case 'chai':
      return (
        body +
        eyes +
        smile +
        line('M102 84C111 83 111 95 101 95', ink, 8) +
        line('M102 84C111 83 111 95 101 95', paper.bg, 2.5) +
        prop('M78 79H104L101 101H81Z', paper.bg) +
        circle(79, 92, 5.5, c.lava) +
        line('M87 72C83 67 91 64 87 58', c.ink2, 3.5) +
        line('M97 72C93 67 101 64 97 58', c.ink2, 3.5)
      );
    case 'flex':
      return (
        line('M34 72L18 66L23 46', c.lava, 11) +
        line('M86 72L102 66L97 46', c.lava, 11) +
        body +
        prop('M35.1 41Q60 45 84.9 41L87.3 47Q60 51 32.7 47Z', c.sticker) +
        rect(46, 54, 7, 9, 2) +
        rect(67, 54, 7, 9, 2) +
        grin
      );
    case 'sparkle':
      return body + eyes + grin + star(88, 22, 15) + star(31, 25, 11);
    case 'crown':
      return (
        body +
        eyes +
        grin +
        prop('M41 33L37 11L50 22L60 7L70 22L83 11L79 33Q60 27 41 33Z', c.sticker)
      );
  }
}
