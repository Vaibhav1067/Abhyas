import { dotWidth } from '@/domain/widgets';
import type { Countdown } from '@/domain/tasks';
import { DOT_MIN_SIZE } from '@/theme/tokens';

import type { WidgetProps } from '../types';
import { headline, quiet } from './brief';
import { clamp, type El, fitText, frame, number, scaled, t, text, textEm } from './kit';

const HOUR = 60;
const DAY = 24 * HOUR;

/**
 * "2d 4h", "5h 20m", "due today", "2d late". The widget may be half an hour old, so the last hour
 * is only "under 1h".
 */
export function countdownWords({ state, days, minutes }: Countdown): string {
  const left = (n: number, m: number) => {
    const [d, h] = [Math.floor(m / DAY), Math.floor((m % DAY) / HOUR)];
    if (minutes === null) return t.inDays(n);
    if (state === 'overdue') return d > 0 ? t.inDays(d) : t.inHours(h, 0);
    return d > 0 ? t.inDays(d, h) : t.inHours(h, m % HOUR);
  };
  if (state === 'overdue')
    return minutes !== null && minutes < HOUR ? t.late : t.lateBy(left(days, minutes ?? 0));
  if (minutes === null) return days === 0 ? t.dueToday : left(days, 0);
  return minutes < HOUR ? t.underHour : left(days, minutes);
}

export const isUrgent = ({ state, minutes }: Countdown) =>
  state !== 'upcoming' || (minutes !== null && minutes < DAY);

const UNIT = 0.52;
const GAP = 0.06;

/** Digits in dots, their units in small bold letters; words alone are all bold. */
function countdownLine(words: string, maxW: number, maxH: number) {
  const parts = [...words.matchAll(/(\d+)([^\d]+)/g)].map(([, n, unit]) => ({ n, unit }));
  const em = (p: (typeof parts)[number]) => dotWidth(p.n) + GAP + textEm(p.unit, 'bold') * UNIT;
  const size = Math.min(maxH / 0.7, maxW / parts.reduce((s, p) => s + em(p), 0));
  if (!/^\d/.test(words) || size < DOT_MIN_SIZE) {
    const plain = Math.min(maxH / 0.86, fitText(words, 34, maxW, 'bold'));
    return {
      w: textEm(words, 'bold') * plain,
      cap: plain * 0.7,
      at: (x: number, base: number, color: string) => [
        text({ text: words, x, base, size: plain, color, face: 'bold', w: maxW }),
      ],
    };
  }
  return {
    w: parts.reduce((s, p) => s + em(p), 0) * size,
    cap: size * 0.7,
    at: (x: number, base: number, color: string) => {
      let left = x;
      return parts.flatMap((p) => {
        const digits = dotWidth(p.n) * size;
        const unitX = left + digits + GAP * size;
        const unitW = textEm(p.unit, 'bold') * UNIT * size;
        const els = [
          // a hair of slack, or rounding could push the digits under Doto's smallest size
          ...number(
            { value: p.n, x: left, base, maxW: digits + 0.1, maxH: size * 0.7 + 0.1 },
            color,
          ),
          text({
            text: p.unit.trim(),
            x: unitX,
            base,
            size: size * UNIT,
            color,
            face: 'bold',
            w: unitW,
          }),
        ];
        left = unitX + unitW;
        return els;
      });
    },
  };
}

/** 2×1 and up: the next deadline and how long is left, in red under a day. */
export function nextUp(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return quiet(props, t.open, '/', c.tile);
  if (!data.deadlines) return quiet(props, t.deadlinesOff, '/plan/tasks', c.tile);
  const { next } = data.deadlines;
  if (!next) return quiet(props, t.nothingDue, '/plan/tasks', c.tile);

  const words = countdownWords(next);
  const color = isUrgent(next) ? c.alertText : c.onTile;
  const beside = W >= 200 && H < 84;
  const pad = 13;
  const padY = clamp(H * 0.14, 5, 14);
  const inner = W - pad * 2;

  const count = countdownLine(words, beside ? inner * 0.5 : inner, H * (beside ? 0.5 : 0.4));
  const titleW = beside ? inner - count.w - 12 : inner;
  const titleH = beside ? H - padY * 2 : H - padY * 2 - count.cap - 4;
  const box = { x: pad, y: padY, w: titleW, h: titleH };

  return frame(
    props,
    c.tile,
    {
      action: { type: 'open', path: `/plan/task?id=${encodeURIComponent(next.id)}` },
      label: `${next.title}, ${words}`,
    },
    ...headline(next.title, box, scaled(clamp(H * 0.15, 13, 18)), c, beside),
    ...count.at(beside ? W - pad - count.w : pad, beside ? (H + count.cap) / 2 : H - padY, color),
  );
}
