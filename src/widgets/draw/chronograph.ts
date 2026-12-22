import { formatQty } from '@/domain/fuel';
import { litDots, litres, ringDots, share } from '@/domain/widgets';

import type { WidgetAction, WidgetProps } from '../types';
import {
  button,
  calm,
  capOf,
  clamp,
  dot,
  type El,
  fitText,
  frame,
  number,
  numberBox,
  scaled,
  svg,
  t,
  text,
} from './kit';

const PAD = 10;

type Dial = {
  name: string;
  value: string;
  goal: string | null;
  p: number;
  bg: string;
  label: string;
  path: Extract<WidgetAction, { type: 'open' }>['path'];
};

/** 4×2: the date like a watch's day window, then a dot-ring sub-dial per module. */
export function chronograph(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return calm(props, t.open);

  const { protein, water, dsa } = data;
  const dials: Dial[] = [];
  if (protein) {
    const [g, goal] = [Math.round(protein.grams), Math.round(protein.goalG)];
    dials.push({
      name: t.protein,
      value: String(g),
      goal: goal > 0 ? t.ofGrams(goal) : null,
      p: share(protein.grams, protein.goalG),
      bg: c.proteinTile,
      label: t.proteinLabel(g, goal),
      path: '/fuel',
    });
  }
  if (water) {
    const goal = water.goalMl > 0 ? formatQty(water.goalMl / 1000) : null;
    dials.push({
      name: t.water,
      value: litres(water.ml),
      goal: goal && t.of(`${goal} L`),
      p: share(water.ml, water.goalMl),
      bg: c.waterTile,
      label: t.waterLabel(litres(water.ml), goal),
      path: '/fuel',
    });
  }
  if (dsa) {
    dials.push({
      name: t.dsa,
      value: String(dsa.solvedToday),
      goal: dsa.todayTarget > 0 ? t.of(String(dsa.todayTarget)) : null,
      p: share(dsa.solvedToday, dsa.todayTarget),
      bg: c.dsaTile,
      label: t.dsaLabel(dsa.solvedToday, dsa.todayTarget),
      path: '/code',
    });
  }

  const dateW = dials.length ? clamp(W * 0.17, 48, 110) : W - PAD * 2;
  const x0 = PAD + dateW + 6;
  const slot = dials.length ? (W - x0 - PAD + 4) / dials.length : 0;
  const nameSize = scaled(H < 150 ? 11 : 13);
  const nameH = nameSize * 1.45;
  const d = Math.min(slot - 6, H - PAD * 2 - nameH);
  const cy = (H - nameH) / 2;

  let body = '';
  const els: El[] = [];
  dials.forEach((dial, i) => {
    const cx = x0 + slot * i + (slot - 6) / 2;
    const dotR = clamp(d * 0.036, 1.7, 4.5);
    const ring = d / 2 - dotR - d * 0.055;
    const dots = ringDots(cx, cy, ring, dotR * 3.3);
    const lit = litDots(dial.p, dots.length);
    body += dot(cx, cy, d / 2, dial.bg);
    dots.forEach((at, j) => {
      const newest = j === lit - 1;
      body += dot(
        at.x,
        at.y,
        newest ? dotR * 1.35 : dotR,
        newest ? c.alert : c.onTile,
        j < lit ? 1 : 0.18,
      );
    });

    const inner = (ring - dotR * 2) * 2;
    const withGoal = inner >= 62 && dial.goal !== null;
    const [maxW, maxH] = [inner * 0.9, d * (withGoal ? 0.27 : 0.32)];
    const cap = capOf(numberBox(dial.value, maxW, maxH));
    const goalSize = withGoal && dial.goal ? fitText(dial.goal, scaled(11), inner * 0.72) : 0;
    const base = cy + (cap - goalSize * 1.25) / 2;
    els.push(
      button({ x: cx - d / 2, y: cy - d / 2, w: d, h: d + nameH }, 'rgba(0, 0, 0, 0)', d / 2, {
        action: { type: 'open', path: dial.path },
        label: dial.label,
      }),
      ...number({ value: dial.value, x: cx, base, maxW, maxH, align: 'center' }, c.onTile),
      text({
        text: dial.name,
        x: cx,
        base: cy + d / 2 + nameSize * 1.1,
        size: fitText(dial.name, nameSize, slot),
        color: c.ink2,
        align: 'center',
        w: slot,
      }),
    );
    if (withGoal && dial.goal)
      els.push(
        text({
          text: dial.goal,
          x: cx,
          base: base + goalSize * 1.25,
          size: goalSize,
          color: c.onTile2,
          align: 'center',
          w: inner,
        }),
      );
  });

  return frame(
    props,
    c.bg,
    { action: { type: 'open', path: '/' }, label: data.dateLabel },
    ...(dials.length ? [svg(W, H, body)] : []),
    ...date(data.dateLabel, dateW, H, dials.length ? 'left' : 'center', props),
    ...els,
  );
}

/** "Tue 22 Dec" as three lines with the day in dots; any other shape stays one line. */
function date(label: string, w: number, H: number, align: 'left' | 'center', { c }: WidgetProps) {
  const [week, day, month] = label.split(' ');
  const x = align === 'left' ? PAD + 2 : PAD + w / 2;
  if (!month)
    return [
      text({
        text: label,
        x,
        base: H / 2 + 5,
        size: fitText(label, scaled(15), w),
        color: c.ink,
        align,
        w,
      }),
    ];
  const size = fitText(week, scaled(clamp(H * 0.1, 13, 20)), w, 'bold');
  const [maxW, maxH] = [w - 6, H * 0.3];
  const cap = capOf(numberBox('00', maxW, maxH));
  const gap = clamp(H * 0.05, 7, 14);
  const base = (H + cap) / 2;
  const line = { x, size, align, w };
  return [
    text({ ...line, text: week, base: base - cap - gap, color: c.ink, face: 'bold' }),
    ...number({ value: day, x, base, maxW, maxH: Math.min(maxH, cap), align }, c.accent),
    text({ ...line, text: month, base: base + gap + size * 0.68, color: c.ink2 }),
  ];
}
