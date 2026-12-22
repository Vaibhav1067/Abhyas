import type { Box } from '@/domain/widgets';
import { strings } from '@/strings';

import type { GymWeek, WidgetProps } from '../types';
import { headline, quiet } from './brief';
import { clamp, type El, fitText, frame, scaled, svg, t, text, textEm } from './kit';

/** Today's session as a big word and a small one: "Pull" · "today". */
export function sessionWords(session: GymWeek['session']): readonly [string, string] {
  if (session === null) return t.session.none;
  return typeof session === 'string' ? t.session[session] : [session.day.trim(), t.today];
}

/** 4×1: today's session and the week as seven small tiles; the words go on top once there is room. */
export function gymWeek(props: WidgetProps): El {
  const { data, c, width: W, height: H } = props;
  if (!data) return quiet(props, t.open);
  if (!data.gym) return quiet(props, t.off(strings.today.streaks.gym));

  const { done, today, session } = data.gym.week;
  const [big, small] = sessionWords(session);
  const stacked = H >= 84;
  const pad = 14;
  const padY = stacked ? 13 : 8;
  const gap = stacked ? 8 : 5;

  const title = scaled(clamp(H * 0.2, 17, 28));
  const top = stacked ? padY + title + 9 : padY;
  const row = stacked ? W - pad * 2 : Math.min(W * 0.6, 7 * 34 + 6 * gap);
  const w = (row - gap * 6) / 7;
  const h = stacked ? H - padY - top : Math.min(H - padY * 2, w * 1.5);
  const letters = strings.split.weekdays.map((name) => name[0]);
  const letter = Math.max(11, Math.min(scaled(stacked ? 13 : 11), w * 0.72));
  const cells: Box[] = done.map((_, i) => ({
    x: W - pad - row + i * (w + gap),
    y: stacked ? top : (H - h) / 2,
    w,
    h,
  }));

  const rect = (b: Box, out: number, paint: string) =>
    `<rect x="${b.x - out}" y="${b.y - out}" width="${b.w + out * 2}" height="${b.h + out * 2}" rx="${Math.min(b.w * 0.32, 10) + out}" ${paint}/>`;
  const wordsW = W - pad * 2 - row - 8;

  return frame(
    props,
    c.bg,
    {
      action: { type: 'open', path: '/train' },
      label: t.gymWeekLabel(
        `${big} ${small}`,
        strings.split.weekdays.filter((_, i) => done[i]).join(', '),
      ),
    },
    svg(
      W,
      H,
      cells
        .map(
          (b, i) =>
            (done[i]
              ? rect(b, 0, `fill="${c.session}"`)
              : rect(
                  b,
                  -0.75,
                  `fill="none" stroke="${c.ink}" stroke-opacity="0.3" stroke-width="1.5"`,
                )) +
            (i === today ? rect(b, 2.25, `fill="none" stroke="${c.alert}" stroke-width="2"`) : ''),
        )
        .join(''),
    ),
    ...cells.map((b, i) =>
      text({
        text: letters[i],
        x: b.x + b.w / 2,
        base: b.y + b.h / 2 + letter * 0.34,
        size: letter,
        color: done[i] ? c.onSession : c.ink2,
        align: 'center',
        w: b.w + 4,
      }),
    ),
    ...(stacked
      ? headline(`${big} ${small}.`, { x: pad, y: padY, w: W - pad * 2, h: title * 1.1 }, title, c)
      : beside(big, small, wordsW)),
  );

  function beside(first: string, second: string, room: number): El[] {
    // a long split day takes both lines
    if (textEm(first, 'bold') * 11 > room)
      return headline(first, { x: pad, y: 5, w: room, h: H - 10 }, scaled(15), c, true);
    const size = fitText(first, Math.min(scaled(17), H * 0.42), room, 'bold');
    const under = fitText(second, Math.min(scaled(12), H * 0.31), room);
    const block = size * 0.7 + 5 + under * 0.75;
    const base = (H - block) / 2 + size * 0.7;
    return [
      text({ text: first, x: pad, base, size, color: c.ink, face: 'bold', w: room }),
      text({
        text: second,
        x: pad,
        base: base + 5 + under * 0.75,
        size: under,
        color: c.ink2,
        w: room,
      }),
    ];
  }
}
