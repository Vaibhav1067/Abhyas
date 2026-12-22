import { type Box, fitGrid, share } from '@/domain/widgets';

import type { WidgetHabit, WidgetProps } from '../types';
import {
  button,
  calm,
  clamp,
  type El,
  fitText,
  frame,
  number,
  numberBox,
  scaled,
  sticker,
  stickerSize,
  svg,
  t,
  text,
} from './kit';

const PAD = 12;
const COUNT_CAP = 17;

/** 4×2 or taller: today's habits as big tick circles, as many as the height has rows for. */
export function rituals(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return calm(props, t.open, c.habitTile);
  let habits = data.habits;
  if (!habits) return calm(props, t.ritualsOff, c.habitTile);
  if (!habits.length) return calm(props, t.noHabits, c.habitTile, '/plan/habits');

  const done = habits.filter((h) => h.done).length;
  const count = `${done}/${habits.length}`;
  const countBox = numberBox(count, W * 0.4, COUNT_CAP);
  const headBase = PAD + COUNT_CAP - 2;

  const nameSize = scaled(H < 150 ? 11 : 12);
  const gridY = headBase + 7;
  const gridH = H - gridY - 6;
  const oneLine = nameSize * 1.35;
  const grid = fitGrid(
    habits.length,
    (W - 12) / Math.max(56, nameSize * 4),
    gridH / (40 + oneLine),
  );
  // each keeps its place, so a second impatient tap can't land on its neighbour; only when some
  // don't fit do the undone ones come first
  if (grid.more) habits = [...habits].sort((a, b) => Number(a.done) - Number(b.done));
  const cellW = (W - 12) / grid.cols;
  const cellH = gridH / grid.rows;
  const lines = cellH >= 44 + oneLine + nameSize * 1.2 ? 2 : 1;
  const nameH = oneLine + (lines - 1) * nameSize * 1.2;
  const d = clamp(Math.min(cellW - 10, cellH - nameH - 2), 24, 84);
  // keep a short grid together in the middle of a tall tile
  const slack = Math.max(0, cellH - nameH - d) / 2;
  const cell = (i: number): Box => ({
    x: 6 + (i % grid.cols) * cellW,
    y: gridY + Math.floor(i / grid.cols) * cellH,
    w: cellW,
    h: cellH,
  });

  let body = '';
  const els: El[] = [];
  const name = (b: Box, s: string) =>
    text({
      text: s,
      x: b.x + b.w / 2,
      base: b.y + slack + d + nameSize * 1.05,
      // a long word shrinks a little, never under 10.5, before it is cut
      size: Math.max(
        fitText(lines > 1 ? longest(s) : s, nameSize, b.w - 6),
        Math.min(nameSize, 10.5),
      ),
      color: c.onTile,
      align: 'center',
      w: b.w - 6,
      lines,
    });
  const middle = (b: Box, s: string, face: 'ui' | 'bold') => {
    const size = fitText(s, d * 0.34, d * 0.74, face);
    return text({
      text: s,
      x: b.x + b.w / 2,
      base: b.y + slack + d / 2 + size * 0.34,
      size,
      color: c.onTile,
      face,
      align: 'center',
      w: d,
    });
  };

  habits.slice(0, grid.shown).forEach((h, i) => {
    const b = cell(i);
    body += circle(h, b.x + b.w / 2, b.y + slack + d / 2, d, c.onTile, c.habitTile);
    const counted = h.target > 1;
    els.push(
      button(b, 'rgba(0, 0, 0, 0)', 14, {
        action: { type: 'habit', habitId: h.id, done: !h.done },
        label: counted
          ? t.habitCountLabel(h.name, h.value, h.target)
          : t.habitLabel(h.name, h.done),
      }),
      name(b, h.name),
      ...(counted && !h.done ? [middle(b, `${h.value}/${h.target}`, 'bold')] : []),
    );
  });
  if (grid.more) {
    const b = cell(grid.shown);
    body += ring(b.x + b.w / 2, b.y + slack + d / 2, d, c.onTile, 0.4, 'stroke-dasharray="1 6"');
    els.push(
      button(b, 'rgba(0, 0, 0, 0)', 14, {
        action: { type: 'open', path: '/plan/habits' },
        label: t.moreLabel(grid.more),
      }),
      middle(b, t.add(grid.more), 'bold'),
      name(b, t.more),
    );
  }

  const stuck = stickerSize(t.allDone, 13);
  return frame(
    props,
    c.habitTile,
    { action: { type: 'open', path: '/plan/habits' }, label: t.ritualsLabel(done, habits.length) },
    svg(W, H, body),
    text({
      text: t.rituals,
      x: PAD,
      base: headBase - 1,
      size: scaled(13),
      color: c.onTile2,
      w: W * 0.4,
    }),
    ...number(
      { value: count, x: W - PAD - countBox.w, base: headBase, maxW: W * 0.4, maxH: COUNT_CAP },
      c.onTile,
    ),
    ...els,
    ...(done === habits.length
      ? sticker(c, t.allDone, W - PAD - countBox.w - stuck.w - 8, 7, 13, -6)
      : []),
  );
}

const longest = (s: string) => s.split(' ').reduce((a, b) => (b.length > a.length ? b : a));

const ring = (cx: number, cy: number, d: number, ink: string, opacity: number, extra = '') =>
  `<circle cx="${cx}" cy="${cy}" r="${d / 2 - 2}" fill="none" stroke="${ink}" stroke-width="3" stroke-opacity="${opacity}" stroke-linecap="round" ${extra}/>`;

/** Solid with a tick when done; otherwise a ring, filling clockwise for a counted habit. */
function circle(h: WidgetHabit, cx: number, cy: number, d: number, ink: string, paper: string) {
  const r = d / 2 - 2;
  if (h.done) {
    const at = (x: number, y: number) => `${cx + x * d} ${cy + y * d}`;
    return (
      `<circle cx="${cx}" cy="${cy}" r="${d / 2 - 0.5}" fill="${ink}"/>` +
      `<path d="M${at(-0.2, 0.02)}L${at(-0.05, 0.17)}L${at(0.22, -0.15)}" fill="none" stroke="${paper}" stroke-width="${d * 0.1}" stroke-linecap="round" stroke-linejoin="round"/>`
    );
  }
  const p = share(h.value, h.target);
  const around = 2 * Math.PI * r;
  return (
    ring(cx, cy, d, ink, 0.28) +
    (p > 0
      ? ring(
          cx,
          cy,
          d,
          ink,
          1,
          `stroke-dasharray="${p * around} ${around}" transform="rotate(-90 ${cx} ${cy})"`,
        )
      : '')
  );
}
