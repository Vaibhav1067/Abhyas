/**
 * Shared bits of the home-screen widgets. A widget is one SVG string with text and tap areas laid
 * over it at exact positions, so both themes and every size share the same geometry.
 *
 * Everything here is a plain function, not a component: the library walks the element tree itself
 * and a component touched by the React Compiler (hooks inside) would throw there.
 */
import { createElement, type JSX } from 'react';
import { PixelRatio } from 'react-native';
import {
  type ColorProp,
  type CommonStyleProps,
  OverlapWidget,
  SvgWidget,
  TextWidget,
} from 'react-native-android-widget';

import {
  type Blob,
  type Box,
  DOT_CAP,
  DOT_POINT,
  dotSize,
  dotWidth,
  levelY,
  liquidPath,
  surfacePath,
} from '@/domain/widgets';
import { strings } from '@/strings';
import { bento, type ColorTokens, DOT_MIN_SIZE, font, maxFontScale, night } from '@/theme/tokens';

import { tap } from '../actions';
import type { WidgetAction, WidgetProps } from '../types';

export const isNight = (c: ColorTokens) => c.bg === night.bg;

export type El = JSX.Element;
export const t = strings.widgets;

const paint = (color: string) => color as ColorProp;
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/**
 * The system font size, capped like the rest of the app. We apply it ourselves (the library's
 * `allowFontScaling` has no cap), so a label's size is known while the layout is worked out.
 */
export const scaled = (size: number) => size * clamp(PixelRatio.getFontScale(), 0.85, maxFontScale);

// ─── text ────────────────────────────────────────────────────────────────────────────────────────

/** Font box over and under the baseline, em (from the ttf files): Android pads a TextView by it. */
const FACES = {
  ui: { family: font.ui, top: 1.142, bottom: 0.355, wide: 1 },
  bold: { family: font.uiBold, top: 1.158, bottom: 0.393, wide: 1.05 },
  dot: { family: font.dot, top: 0.9, bottom: 0.3, wide: 1 },
  marker: { family: font.marker, top: 1.11, bottom: 0.318, wide: 1.05 },
} as const;
type Face = keyof typeof FACES;
const LINE = 1.2;

/** Roughly how wide a text runs, in em; a little generous so it never clips. */
export const textEm = (s: string, face: Face = 'ui') =>
  [...s].reduce(
    (w, ch) => w + (/[\sijlft.,'·|/()-]/.test(ch) ? 0.36 : /[mwMW]/.test(ch) ? 0.95 : 0.63),
    0,
  ) * FACES[face].wide;

/** `size`, or smaller when the text would not fit in `maxW`. */
export const fitText = (s: string, size: number, maxW: number, face: Face = 'ui') =>
  Math.min(size, maxW / Math.max(0.5, textEm(s, face)));

const at = (b: Box): CommonStyleProps => ({
  marginLeft: b.x,
  marginTop: b.y,
  width: b.w,
  height: b.h,
});

type TextProps = {
  text: string;
  /** left edge, centre or right edge, by `align` */
  x: number;
  /** y of the (first) baseline */
  base: number;
  size: number;
  color: string;
  face?: Face;
  align?: 'left' | 'center' | 'right';
  /** room for the text; longer text ends in "…" */
  w: number;
  lines?: number;
  spacing?: number;
};

export function text(p: TextProps): El {
  const { face = 'ui', align = 'left', lines = 1, w, size } = p;
  const f = FACES[face];
  return createElement(TextWidget, {
    text: p.text,
    allowFontScaling: false,
    maxLines: lines,
    truncate: 'END',
    style: {
      ...at({
        x: align === 'left' ? p.x : align === 'center' ? p.x - w / 2 : p.x - w,
        y: p.base - f.top * size,
        w,
        h: Math.ceil((f.top + f.bottom + LINE * (lines - 1)) * size),
      }),
      color: paint(p.color),
      fontFamily: f.family,
      fontSize: size,
      textAlign: align,
      ...(p.spacing ? { letterSpacing: p.spacing } : {}),
    },
  });
}

type NumberProps = {
  value: string;
  x: number;
  base: number;
  maxW: number;
  maxH: number;
  align?: 'left' | 'center';
};

/** Size and width a number will get: Doto, or Bricolage where Doto would be under 22. */
export function numberBox(value: string, maxW: number, maxH: number) {
  const dot = dotSize(value, maxW, maxH);
  if (dot >= DOT_MIN_SIZE) return { dot: true, size: dot, w: dotWidth(value) * dot };
  const size = Math.min(fitText(value, 100, maxW, 'bold'), maxH / 0.66);
  return { dot: false, size, w: textEm(value, 'bold') * size };
}

/** A big number, in dots. The decimal point is a square pixel, as in the app's DotNumber. */
export function number(p: NumberProps, color: string): El[] {
  const { dot, size, w } = numberBox(p.value, p.maxW, p.maxH);
  const left = p.align === 'center' ? p.x - w / 2 : p.x;
  if (!dot)
    return [text({ text: p.value, x: left, base: p.base, size, color, face: 'bold', w: w + 4 })];
  let x = left;
  return p.value.split('.').flatMap((part, i) => {
    const out: El[] = [];
    if (i > 0) {
      const px = Math.round(size * 0.1);
      out.push(fill({ x: x + (DOT_POINT * size - px) / 2, y: p.base - px, w: px, h: px }, color));
      x += DOT_POINT * size;
    }
    const partW = dotWidth(part) * size;
    // the box is a digit wider than the text, so the pulled-in last digit is not cut
    const box = { x, base: p.base, w: partW + size * 0.3 };
    out.push(text({ ...box, text: part, size, color, face: 'dot', spacing: -size * 0.06 }));
    x += partW;
    return out;
  });
}
export const capOf = (n: { dot: boolean; size: number }) => n.size * (n.dot ? DOT_CAP : 0.66);

// ─── surfaces ────────────────────────────────────────────────────────────────────────────────────

/** A plain rectangle, optionally rounded. */
export const fill = (b: Box, color: string, radius = 0): El =>
  createElement(OverlapWidget, {
    style: { ...at(b), backgroundColor: paint(color), borderRadius: radius },
  });

export const svg = (w: number, h: number, body: string): El =>
  createElement(SvgWidget, {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`,
    style: { width: w, height: h },
  });

type Tap = { action: WidgetAction; label: string };

/** A tile inside the widget that does its own thing when tapped. Children sit inside its box. */
export const button = (b: Box, bg: string, radius: number, tapped: Tap, ...children: El[]): El =>
  createElement(
    OverlapWidget,
    {
      ...tap(tapped.action),
      accessibilityLabel: tapped.label,
      style: {
        ...at(b),
        backgroundColor: paint(bg),
        borderRadius: Math.min(radius, b.h / 2, b.w / 2),
        overflow: 'hidden',
      },
    },
    ...children,
  );

/** The widget itself: one bento tile, tappable wherever no button lies on top. */
export const frame = (p: WidgetProps, bg: string, tapped: Tap, ...children: El[]): El =>
  createElement(
    OverlapWidget,
    {
      ...tap(tapped.action),
      accessibilityLabel: tapped.label,
      style: {
        width: 'match_parent',
        height: 'match_parent',
        backgroundColor: paint(bg),
        borderRadius: Math.min(bento.radius, p.width / 2),
        overflow: 'hidden',
      },
    },
    ...children,
  );

/** Cut a drawing at `y`: `above` shows over the line, `below` under it (ink in and out of lava). */
export function split(w: number, h: number, y: number | null, above: El[], below: El[]): El[] {
  if (y === null) return above;
  const part = (top: number, height: number, els: El[]) =>
    createElement(
      OverlapWidget,
      { style: at({ x: 0, y: top, w, h: height }) },
      createElement(OverlapWidget, { style: at({ x: 0, y: -top, w, h }) }, ...els),
    );
  const cut = Math.round(clamp(y, 1, h - 1));
  return [part(0, cut, above), part(cut, h - cut, below)];
}

export const dot = (x: number, y: number, r: number, color: string, opacity = 1) =>
  `<circle cx="${x}" cy="${y}" r="${Math.round(r * 100) / 100}" fill="${color}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ''}/>`;

type Pool = {
  /** 0–1 */
  p: number;
  x0: number;
  x1: number;
  /** surface when full, surface when empty, and how deep to paint */
  top: number;
  empty: number;
  bottom: number;
  wave: number;
  blobs?: Blob[];
};

/** Still liquid. Water carries its sheen and meniscus from the tokens; lava is one flat colour. */
export function pool(
  c: ColorTokens,
  kind: 'lava' | 'water',
  l: Pool,
): { y: number | null; svg: string } {
  const y = levelY(l.p, l.top, l.empty);
  if (y === null) return { y, svg: '' };
  const surface = surfacePath(l.x0, l.x1, y, l.wave, l.blobs);
  const d = liquidPath(surface, l.x0, l.x1, l.bottom);
  if (kind === 'lava') return { y, svg: `<path d="${d}" fill="${c.lava}"/>` };
  const y1 = Math.round(y);
  return {
    y,
    svg:
      `<defs><linearGradient id="w" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y1 + 46}">` +
      `<stop offset="0" stop-color="${c.waterSheen}"/><stop offset="1" stop-color="${c.water}"/></linearGradient></defs>` +
      `<path d="${d}" fill="url(#w)"/>` +
      `<path d="${surface}" fill="none" stroke="${c.waterSurface}" stroke-width="2.5"/>`,
  };
}

// ─── stickers and the quiet tile ─────────────────────────────────────────────────────────────────

export const stickerSize = (label: string, size: number) => ({
  w: Math.ceil(textEm(label, 'marker') * size + 12),
  h: Math.ceil(size * 1.5 + 3),
});

/** A paper sticker, stuck on at an angle; the hard shadow is Paper only (DESIGN.md). */
export function sticker(
  c: ColorTokens,
  label: string,
  x: number,
  y: number,
  size: number,
  tilt = -8,
): El[] {
  const { w, h } = stickerSize(label, size);
  const paper = (dx: number, color: string, ...children: El[]) =>
    createElement(
      OverlapWidget,
      {
        style: {
          ...at({ x: x + dx, y: y + dx, w, h }),
          backgroundColor: paint(color),
          borderRadius: 5,
          rotation: tilt,
        },
      },
      ...children,
    );
  const ink = text({
    text: label,
    x: w / 2,
    base: h / 2 + size * 0.36,
    size,
    color: c.onSticker,
    face: 'marker',
    align: 'center',
    w,
  });
  return [...(isNight(c) ? [] : [paper(2, 'rgba(0, 0, 0, 0.15)')]), paper(0, c.sticker, ink)];
}

/** Mochi, from the 120-unit box in scripts/make-assets.py, `h` dp tall and centred on (cx, cy). */
function mochi(c: ColorTokens, cx: number, cy: number, h: number) {
  const k = h / 80;
  const ink = c.onSticker;
  return (
    `<g transform="translate(${cx - 60 * k} ${cy - 66 * k}) scale(${k})">` +
    `<path fill="${c.lava}" d="M30 62C30 38 46 26 60 26C74 26 90 38 90 62C90 80 78 90 60 90C42 90 30 80 30 62Z"/>` +
    `<path fill="${c.lava}" d="M65 86C65 95 69 98 71.5 98C75 98 78 94 77 83Z"/>` +
    dot(72, 104, 2.8, c.lava) +
    `<ellipse cx="42" cy="68" rx="5" ry="3" fill="${c.sticker}" fill-opacity="0.5"/>` +
    `<ellipse cx="78" cy="68" rx="5" ry="3" fill="${c.sticker}" fill-opacity="0.5"/>` +
    `<rect x="46" y="52" width="7" height="10" rx="2" fill="${ink}"/>` +
    `<rect x="67" y="52" width="7" height="10" rx="2" fill="${ink}"/>` +
    `<path d="M55 70Q60 75 65 70" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/></g>`
  );
}

/** Nothing to show: Mochi (when there is room) and one calm line. The whole tile opens the app. */
export function calm(
  p: WidgetProps,
  line: string,
  bg = p.c.bg,
  path: Extract<WidgetAction, { type: 'open' }>['path'] = '/',
): El {
  const { width: W, height: H, c } = p;
  const words = line.split(' ');
  const longest = Math.max(...words.map((w) => textEm(w)));
  const size = Math.min(scaled(15), (W - 10) / longest);
  let lines = 1;
  let run = 0;
  for (const word of words) {
    const em = textEm(word);
    if (run > 0 && (run + 0.36 + em) * size > W - 10) {
      lines += 1;
      run = em;
    } else run += em + (run > 0 ? 0.36 : 0);
  }
  const textH = lines * LINE * size;
  const face = Math.min(W, H) >= 100 ? clamp(H * 0.38, 36, 84) : 0;
  const top = (H - textH - face - (face ? 8 : 0)) / 2;
  return frame(
    p,
    bg,
    { action: { type: 'open', path }, label: line },
    ...(face ? [svg(W, H, mochi(c, W / 2, top + face / 2, face))] : []),
    text({
      text: line,
      x: W / 2,
      base: top + face + (face ? 8 : 0) + size * 0.95,
      size,
      color: c.onTile,
      align: 'center',
      w: W - 8,
      lines,
    }),
  );
}
