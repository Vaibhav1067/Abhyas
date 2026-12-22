import { strings } from '@/strings';

import { HEAT_WEEKS, type OpenPath, type WidgetProps } from '../types';
import { calm, clamp, type El, frame, scaled, svg, t, text, textEm } from './kit';

/** level → opacity of the lit colour, as in ui/Heatmap */
const STEPS = [0.08, 0.35, 0.6, 0.8, 1];
const DAYS = 7;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** A rounded square, short enough to repeat 112 times. */
function square(x: number, y: number, s: number, r: number) {
  const [i, q] = [r1(s - 2 * r), r1(r)];
  return `M${r1(x + r)} ${r1(y)}h${i}q${q} 0 ${q} ${q}v${i}q0 ${q} ${-q} ${q}h${-i}q${-q} 0 ${-q} ${-q}v${-i}q0 ${-q} ${q} ${-q}z`;
}

/** 4×2: sixteen weeks as a grid of squares, today outlined, in the look of the source's screen. */
export function heatmap(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return calm(props, t.open);
  if (!data.heat) return calm(props, t.heatOff);

  const { source, levels, today } = data.heat;
  const name = strings.today.streaks[source];
  const path: OpenPath = { dsa: '/code', gym: '/train', habits: '/plan/habits' }[
    source
  ] as OpenPath;
  const lit = source === 'gym' ? c.session : c.ink;

  const pad = clamp(Math.min(W, H) * 0.09, 10, 16);
  const size = scaled(H < 150 ? 11 : 13);
  const [w, h] = [W - pad * 2, H - pad * 2];
  const [titleW, titleH] = [textEm(name) * size + 10, size * 0.75 + 8];
  // the title goes over the grid, or beside it where that leaves room for bigger squares
  const over = Math.min(w / HEAT_WEEKS, (h - titleH) / DAYS);
  const beside = Math.min((w - titleW) / HEAT_WEEKS, h / DAYS);
  const pitch = Math.max(over, beside);
  const gap = clamp(pitch * 0.18, 2, 4);
  const cell = pitch - gap;
  const [gridW, gridH] = [pitch * HEAT_WEEKS - gap, pitch * DAYS - gap];
  const x0 = beside > over ? W - pad - gridW : (W - gridW) / 2;
  const y0 = beside > over ? (H - gridH) / 2 : pad + titleH + (h - titleH - gridH) / 2;
  const at = (i: number) => [x0 + Math.floor(i / DAYS) * pitch, y0 + (i % DAYS) * pitch] as const;

  const rows = STEPS.map((opacity, level) => {
    const d = levels
      .map((l, i) => (l === level ? square(...at(i), cell, clamp(cell * 0.2, 2, 3)) : ''))
      .join('');
    if (!d) return '';
    // an empty day is a trace of ink: Paper's beige dotOff is darker than a light day on Gym
    return `<path d="${d}" fill="${level === 0 ? c.ink : lit}" fill-opacity="${opacity}"/>`;
  });
  const [tx, ty] = at(today);
  const ring = square(tx + 1, ty + 1, cell - 2, 2);

  return frame(
    props,
    source === 'dsa' ? c.dsaTile : c.tile,
    { action: { type: 'open', path }, label: t.heatLabel(name, HEAT_WEEKS) },
    svg(
      W,
      H,
      rows.join('') + `<path d="${ring}" fill="none" stroke="${c.alert}" stroke-width="2"/>`,
    ),
    text({
      text: name,
      x: beside > over ? pad : x0,
      base: pad + size * 0.75,
      size,
      color: c.onTile,
      w: titleW,
    }),
  );
}
