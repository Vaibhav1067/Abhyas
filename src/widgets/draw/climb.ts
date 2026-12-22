import { climb as climbShape } from '@/domain/widgets';

import type { WidgetProps } from '../types';
import {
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
  sticker,
  stickerSize,
  svg,
  t,
  text,
} from './kit';

/** 2×2: problems and days left over a mountain whose red climber stands at today's camp. */
export function climb(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return calm(props, t.open, c.dsaTile);
  if (!data.dsa) return calm(props, t.off(t.dsa), c.dsaTile);

  const { solved, target, daysLeft } = data.dsa;
  const climbing = target > solved;
  const summit = target > 0 && !climbing;
  const left = climbing ? target - solved : solved;
  const days = daysLeft > 0 ? t.days(daysLeft) : daysLeft === 0 ? t.lastDay : null;
  const note = climbing ? [t.toGo, days].filter(Boolean).join(' · ') : t.solved;

  const pad = clamp(Math.min(W, H) * 0.08, 10, 16);
  const noteSize = fitText(note, scaled(H < 150 ? 11 : 13), W - pad * 2);
  const [maxW, maxH] = [Math.min(W - pad * 2, H * 0.75), H * 0.25];
  const cap = capOf(numberBox(String(left), maxW, maxH));
  const numBase = pad + cap;
  const noteBase = numBase + 6 + noteSize * 0.75;

  const flagH = clamp(H * 0.1, 11, 18);
  const y = noteBase + noteSize * 0.35 + flagH + 2;
  const dotR = clamp(Math.min(W, H) * 0.012, 1.5, 2.6);
  const m = climbShape({ x: 0, y, w: W, h: H - y }, solved, target, dotR * 3.6);
  const ridge = m.ridge.map((q) => `${q.x} ${q.y}`).join('L');
  const { peak, climber } = m;
  const pole = peak.y - flagH;
  const flag = summit ? c.alert : c.onTile;

  return frame(
    props,
    c.dsaTile,
    { action: { type: 'open', path: '/code/log' }, label: t.climbLabel(left, note) },
    svg(
      W,
      H,
      `<path d="M${ridge}L${W} ${H}L0 ${H}Z" fill="${c.onTile}" fill-opacity="0.14"/>` +
        `<path d="M${peak.x - 1} ${peak.y}L${peak.x - 1} ${pole}L${peak.x + flagH * 0.75} ${pole + flagH * 0.28}L${peak.x + 1} ${pole + flagH * 0.56}L${peak.x + 1} ${peak.y}Z" fill="${flag}"/>` +
        `<path d="M${ridge}" fill="none" stroke="${c.onTile}" stroke-width="2.5" stroke-linejoin="round"/>` +
        m.dots.map((q) => dot(q.x, q.y, dotR, c.onTile, q.passed ? 1 : 0.35)).join('') +
        dot(climber.x, climber.y, dotR * 4, c.dsaTile) +
        dot(climber.x, climber.y, dotR * 2.9, c.alert),
    ),
    ...number({ value: String(left), x: pad, base: numBase, maxW, maxH }, c.onTile),
    text({ text: note, x: pad, base: noteBase, size: noteSize, color: c.onTile2, w: W - pad }),
    ...(summit
      ? sticker(
          c,
          t.summit,
          (W - stickerSize(t.summit, 13).w) / 2,
          H - stickerSize(t.summit, 13).h - 5,
          13,
          -5,
        )
      : []),
  );
}
