import { cloneElement, createElement } from 'react';
import { FlexWidget } from 'react-native-android-widget';

import type { Box } from '@/domain/widgets';
import { strings } from '@/strings';

import type { WidgetProps } from '../types';
import { calm, clamp, type El, fitText, frame, scaled, t, text, textEm } from './kit';

const MIN_SIZE = 11;
const LEADING = 1.08;

/** Line breaks for bold text. A word wider than `w` gets its own line. */
export function wrap(s: string, size: number, w: number): string[] {
  const lines: string[] = [];
  for (const word of s.trim().split(/ +/)) {
    const longer = `${lines[lines.length - 1]} ${word}`;
    if (lines.length && textEm(longer, 'bold') * size <= w) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/**
 * Bold text up to `max`, or as big as its box allows, in tight lines from the top (or centred on
 * `middle`), its full stop in the accent.
 */
export function headline(
  s: string,
  box: Box,
  max: number,
  c: WidgetProps['c'],
  middle = false,
): El[] {
  const fits = (size: number) => {
    const lines = wrap(s, size, box.w);
    return (
      lines.length * LEADING * size <= box.h &&
      lines.every((line) => textEm(line, 'bold') * size <= box.w)
    );
  };
  let size = max;
  while (size > MIN_SIZE && !fits(size)) size = Math.max(MIN_SIZE, size - 0.5);

  const all = wrap(s, size, box.w);
  const room = Math.max(1, Math.floor(box.h / (LEADING * size)));
  // what is left over goes on the last line, which ends in "…"
  const lines =
    all.length > room ? [...all.slice(0, room - 1), all.slice(room - 1).join(' ')] : all;
  const top = box.y + (middle ? (box.h - lines.length * LEADING * size) / 2 + size * 0.1 : 0);
  const line = { size, face: 'bold', w: box.w } as const;
  return lines.map((words, i) => {
    const at = { ...line, x: box.x, base: top + (0.76 + LEADING * i) * size };
    const stop = i === lines.length - 1 && all.length <= room && words.endsWith('.');
    if (!stop) return text({ ...at, text: words, color: c.ink });
    const inline = (part: string, color: string) => {
      const el = text({ ...line, text: part, x: 0, base: 0, color });
      return cloneElement(el, {
        style: { ...el.props.style, marginTop: 0, marginLeft: 0, width: 'wrap_content' },
      });
    };
    const { marginLeft, marginTop, width, height } = text({ ...at, text: '', color: c.ink }).props
      .style;
    return createElement(
      FlexWidget,
      { style: { flexDirection: 'row', marginLeft, marginTop, width, height } },
      inline(words.slice(0, -1), c.ink),
      inline('.', c.accent),
    );
  });
}

/** `calm`, for a tile too low for its Mochi: just the line, as big as fits. */
export function quiet(
  props: WidgetProps,
  line: string,
  path: Parameters<typeof calm>[3] = '/',
  bg = props.c.bg,
): El {
  const { width: W, height: H, c } = props;
  if (H >= 100) return calm(props, line, bg, path);
  const box = { x: 14, y: 4, w: W - 24, h: H - 8 };
  return frame(
    props,
    bg,
    { action: { type: 'open', path }, label: line },
    ...headline(line, box, scaled(17), c, true),
  );
}

/** 4×2: the day in one sentence, set like a printed card, over a small date line. */
export function brief(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return calm(props, t.open);

  const line = data.brief || strings.today.brief.clear;
  const pad = clamp(Math.min(W, H) * 0.11, 12, 18);
  const w = W - pad * 2;
  const dateSize = fitText(data.dateLabel, scaled(H < 150 ? 11 : 13), w);
  const dateBase = H - pad;
  const h = dateBase - dateSize * 0.75 - 6 - pad;
  return frame(
    props,
    c.bg,
    { action: { type: 'open', path: '/' }, label: `${data.dateLabel}. ${line}` },
    // "28 g" stays on one line
    ...headline(
      line.replace(/(\d) g /g, '$1\u00a0g '),
      { x: pad, y: pad, w, h },
      clamp(H * 0.36, 24, 72),
      c,
    ),
    text({ text: data.dateLabel, x: pad, base: dateBase, size: dateSize, color: c.ink2, w }),
  );
}
