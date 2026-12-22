import { MOCHI_BOX } from '@/domain/mochiArt';

import type { WidgetProps } from '../types';
import {
  calm,
  clamp,
  type El,
  fitText,
  frame,
  mochi as blob,
  scaled,
  svg,
  t,
  text,
  textEm,
} from './kit';

/** 2×2, or 2×1 with the words beside it: Mochi in today's pose and one short line. */
export function mochi(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return calm(props, t.open);

  const pose = data.mochi;
  const caption = t.mochi[pose];
  const flat = H < 90;
  const pad = flat ? 4 : clamp(Math.min(W, H) * 0.08, 8, 16);
  const room = flat ? W - H - pad * 2 : W - pad * 2;
  const one = fitText(caption, scaled(15), room);
  const lines = flat && one < scaled(11) && caption.includes(' ') ? 2 : 1;
  const longest = Math.max(...caption.split(' ').map((s) => textEm(s)));
  const size = lines === 1 ? one : Math.min(scaled(13), room / longest, H / 2.6);

  // the box every pose fits in, `s` dp wide
  const s = flat ? H - pad : Math.min(W - pad * 2, H - pad * 2 - 6 - size);
  const [x, y] = flat ? [pad, pad / 2] : [(W - s) / 2, (H - s - 6 - size) / 2];
  const k = s / MOCHI_BOX.size;
  const art = blob(c, x + (60 - MOCHI_BOX.x) * k, y + (66 - MOCHI_BOX.y) * k, 80 * k, pose);

  return frame(
    props,
    c.proteinTile,
    { action: { type: 'open', path: '/' }, label: t.mochiLabel(caption) },
    svg(W, H, art),
    // under 11 px only before the launcher has told the size: the drawing says it alone
    ...(size < 11
      ? []
      : [
          text({
            // broken by hand: "Well fed." may fit on one line after all, and would sit too high
            text: lines === 2 ? caption.replace(' ', '\n') : caption,
            x: flat ? H + pad : W / 2,
            base: flat ? H / 2 + size * (lines === 1 ? 0.34 : -0.26) : y + s + 6 + size * 0.75,
            size,
            color: c.onTile,
            align: flat ? 'left' : 'center',
            w: flat ? W - H - pad : W - 8,
            lines,
          }),
        ]),
  );
}
