/**
 * "Bento · Dots · Lava · Summit · Stickers" design tokens (docs/DESIGN.md). Every colour, space,
 * radius and type style in the app comes from here. Paper and Night are two separate looks, but
 * they share the same keys so components never branch on the theme name.
 */

export type ColorTokens = {
  /** screen background */
  bg: string;
  /** primary text; the CTA circle in Paper */
  ink: string;
  /** secondary text, labels */
  ink2: string;
  /** small alert text (overdue): `alert` darkened where it is too light for 11–15 px */
  alertText: string;
  /** neutral tile */
  tile: string;
  /** pressed neutral tile */
  tileHi: string;
  /** unlit dots (DotGrid, Heatmap, Stepper track) */
  dotOff: string;
  /** THE red signal: live dot, climber, overdue */
  alert: string;
  /** the full stop of a headline ("Today.") */
  accent: string;
  /** list separators: dashed in Paper, hairline in Night */
  separator: string;

  /** module tiles (Paper: colour; Night: grey) */
  proteinTile: string;
  dsaTile: string;
  sessionTile: string;
  waterTile: string;
  habitTile: string;
  /** the dark tile (streak) */
  inkTile: string;
  /** text on module tiles */
  onTile: string;
  onTile2: string;
  /** text on the dark tile */
  onInkTile: string;
  /** the big streak number, and the body of the fire beside it */
  streak: string;
  fire: string;
  /** dots of the matrix on the dark tile that are not lit */
  unlit: string;
  /** text on the session tile */
  onSession: string;
  onSession2: string;

  /** liquids */
  lava: string;
  water: string;
  /** meniscus line on the water (Night only; equals `water` in Paper) */
  waterSurface: string;
  /** water colour just under the surface (Night's blue sheen; equals `water` in Paper) */
  waterSheen: string;
  /** text sitting in a liquid */
  onLava: string;
  onWater: string;
  /** the protein scoop, and three close tones of the whey it pours */
  scoop: string;
  scoopShade: string;
  powderLight: string;
  powder: string;
  powderShade: string;

  /** module tones for small marks (lit dots, quick-add tiles) */
  dsa: string;
  session: string;
  habit: string;

  /** stickers: paper sticker + cut-out circle */
  sticker: string;
  onSticker: string;
  cutout: string;
  onCutout: string;

  /** the printed workout receipt */
  receipt: string;
  onReceipt: string;
  onReceipt2: string;

  /** call-to-action circle (→) */
  cta: string;
  onCta: string;

  /** the floating tab bar */
  bar: string;
  onBar: string;
  onBar2: string;

  /** the climb: its tile, thin outlines, and the paper it is built from */
  map: string;
  contour: string;
  trail: string;
  /** sheets still to climb (climbed ones are `dsa`), and both in the shade */
  rock: string;
  rockShade: string;
  mossShade: string;
  tree: string;
  tent: string;

  /** the calendar: its wire, and a page curling up (the light on it, then the shade, then its edge) */
  wire: string;
  wireShine: string;
  roll: string;
  rollLight: string;
  rollShade: string;
  rollDark: string;
  rollEdge: string;

  /** the sky of dots over Today: high sun, low sun, its glow on the horizon, then each hour's dots */
  skySun: string;
  skyLow: string;
  skyDusk: string;
  skyDay: string;
  skyNight: string;
  skyMoon: string;
  skyStar: string;
  skyCloud: string;
  skyRain: string;

  /** dim layer behind sheets */
  scrim: string;
};

export const paper: ColorTokens = {
  bg: '#F3F0E8',
  ink: '#111111',
  // DESIGN.md says #4A463E; darkened a step so 11 px labels pass AA on the violet session tile
  ink2: '#45413A',
  alertText: '#C41A1A',
  tile: '#FFFFFF',
  tileHi: '#F7F4EC',
  dotOff: '#DDD6C5',
  // DESIGN.md says #FF2D2D; a hair deeper so the climber dot keeps 3:1 on the cream summit map
  alert: '#F52525',
  accent: '#FF5A1F',
  separator: '#C9C1AE',

  proteinTile: '#FFE1D3',
  dsaTile: '#C8F169',
  sessionTile: '#B9A7FF',
  waterTile: '#DDF0FF',
  habitTile: '#FFB4C8',
  inkTile: '#111111',
  onTile: '#111111',
  onTile2: '#45413A',
  onInkTile: '#F3F0E8',
  streak: '#FFE14D',
  fire: '#FF5A1F',
  unlit: '#2A2A2A',
  onSession: '#111111',
  onSession2: '#2E2A40',

  lava: '#FF5A1F',
  water: '#3BA8FF',
  waterSurface: '#3BA8FF',
  waterSheen: '#3BA8FF',
  onLava: '#111111',
  onWater: '#111111',
  scoop: '#2B2B2B',
  scoopShade: '#111111',
  powderLight: '#FFF6E2',
  powder: '#F3DDB0',
  powderShade: '#D2A868',

  dsa: '#C8F169',
  session: '#B9A7FF',
  habit: '#FFB4C8',

  sticker: '#FFE14D',
  onSticker: '#111111',
  cutout: '#111111',
  onCutout: '#FFE14D',

  receipt: '#FFFFFF',
  onReceipt: '#111111',
  onReceipt2: '#45413A',

  cta: '#111111',
  onCta: '#F3F0E8',

  bar: '#111111',
  onBar: '#F3F0E8',
  onBar2: '#8F8B82',

  map: '#ECE6D6',
  contour: '#C4B594',
  trail: '#111111',
  rock: '#FFFFFF',
  rockShade: '#C9BC9B',
  mossShade: '#87A437',
  tree: '#7E9A33',
  tent: '#FFB4C8',

  wire: '#111111',
  wireShine: '#8F8B82',
  roll: '#F7F4EC',
  rollLight: '#FFFFFF',
  rollShade: '#DDD6C5',
  rollDark: '#B8AD93',
  rollEdge: '#9A8F76',

  skySun: '#FFE14D',
  skyLow: '#FF5A1F',
  skyDusk: '#FFB4C8',
  skyDay: '#DDD6C5',
  skyNight: '#B9A7FF',
  skyMoon: '#FFE14D',
  skyStar: '#FFFFFF',
  skyCloud: '#FFFFFF',
  skyRain: '#3BA8FF',

  scrim: 'rgba(17,17,17,0.35)',
};

export const night: ColorTokens = {
  bg: '#0A0A0A',
  ink: '#EDEDED',
  ink2: '#8A8A8A',
  alertText: '#FF4A4A',
  tile: '#161616',
  tileHi: '#1F1F1F',
  dotOff: '#2A2A2A',
  alert: '#FF2D2D',
  accent: '#FF2D2D',
  separator: '#222222',

  proteinTile: '#161616',
  dsaTile: '#161616',
  sessionTile: '#EDEDED',
  waterTile: '#161616',
  habitTile: '#161616',
  inkTile: '#161616',
  onTile: '#EDEDED',
  onTile2: '#8A8A8A',
  onInkTile: '#EDEDED',
  streak: '#FF2D2D',
  fire: '#FF2D2D',
  unlit: '#2A2A2A',
  onSession: '#0A0A0A',
  onSession2: '#4D4D4D',

  lava: '#FF3B1F',
  water: '#3A3A3A',
  waterSurface: '#6FC3FF',
  // a desaturated blue that sinks into the grey: water, without a coloured tile
  waterSheen: '#3A6585',
  onLava: '#0A0A0A',
  onWater: '#EDEDED',
  scoop: '#8A8A8A',
  scoopShade: '#4D4D4D',
  powderLight: '#FBF3E2',
  powder: '#E6D5B0',
  powderShade: '#A58A5E',

  dsa: '#EDEDED',
  session: '#EDEDED',
  habit: '#EDEDED',

  sticker: '#FFE14D',
  onSticker: '#111111',
  cutout: '#FF2D2D',
  onCutout: '#0A0A0A',

  receipt: '#EDEDED',
  onReceipt: '#0A0A0A',
  onReceipt2: '#4D4D4D',

  cta: '#FF2D2D',
  onCta: '#0A0A0A',

  bar: '#161616',
  onBar: '#EDEDED',
  onBar2: '#8A8A8A',

  map: '#0F0F0F',
  contour: '#262626',
  trail: '#EDEDED',
  rock: '#1F1F1F',
  rockShade: '#0C0C0C',
  mossShade: '#7A7A7A',
  tree: '#6A6A6A',
  tent: '#8A8A8A',

  wire: '#8A8A8A',
  wireShine: '#EDEDED',
  roll: '#2E2E2E',
  rollLight: '#484848',
  rollShade: '#1E1E1E',
  rollDark: '#0C0C0C',
  rollEdge: '#6A6A6A',

  skySun: '#EDEDED',
  skyLow: '#FF2D2D',
  skyDusk: '#FF3B1F',
  skyDay: '#2A2A2A',
  skyNight: '#2A2A2A',
  skyMoon: '#EDEDED',
  skyStar: '#EDEDED',
  skyCloud: '#8A8A8A',
  skyRain: '#6FC3FF',

  scrim: 'rgba(0,0,0,0.6)',
};

export type ThemeName = 'paper' | 'night';
export const palettes: Record<ThemeName, ColorTokens> = { paper, night };

/** Bento geometry (DESIGN.md "Layout"). */
export const bento = {
  gap: 8,
  radius: 22,
  pad: 13,
  /** screen side padding */
  side: 14,
  /** one row of the grid; hero tiles span 2 */
  row: 84,
} as const;

/** 4-pt grid for everything that is not the bento itself */
export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  section: 28,
} as const;

/** Font family names as registered with expo-font (see theme/fonts.ts). */
export const font = {
  ui: 'BricolageGrotesque_500Medium',
  uiBold: 'BricolageGrotesque_800ExtraBold',
  /** Doto: numbers only, never below 22 px */
  dot: 'Doto_900Black',
  dotLight: 'Doto_800ExtraBold',
  /** stickers only */
  marker: 'PermanentMarker_400Regular',
  cutout: 'RubikMonoOne_400Regular',
  devanagari: 'NotoSerifDevanagari_400Regular',
} as const;

/** Doto is illegible below this size (DESIGN.md); DotNumber enforces it. */
export const DOT_MIN_SIZE = 22;

/**
 * Type scale 11 · 13 · 15 · 17 · 24 · 30. Weight comes from the family, never `fontWeight`
 * (on Android a fontWeight on a custom family can silently fall back to the system font).
 */
export const type = {
  headline: { fontFamily: font.uiBold, fontSize: 30, lineHeight: 34, letterSpacing: -1 },
  title: { fontFamily: font.uiBold, fontSize: 24, lineHeight: 28, letterSpacing: -0.6 },
  verb: { fontFamily: font.uiBold, fontSize: 17, lineHeight: 21, letterSpacing: -0.3 },
  body: { fontFamily: font.ui, fontSize: 15, lineHeight: 20, letterSpacing: -0.1 },
  caption: { fontFamily: font.ui, fontSize: 13, lineHeight: 17, letterSpacing: 0 },
  label: { fontFamily: font.ui, fontSize: 11, lineHeight: 14, letterSpacing: 0.8 },
} as const;
export type TypeVariant = keyof typeof type;

export const motion = {
  /** the house spring: a touch bouncy */
  spring: { damping: 14, stiffness: 160, mass: 1 },
  /** liquids pour and settle slower */
  liquid: { damping: 16, stiffness: 50, mass: 1 },
  /** the climber walks up the trail */
  climb: { damping: 18, stiffness: 40, mass: 1 },
  /** the ruler comes to rest without bouncing: a bounce would tick back and forth over a mark */
  dial: { damping: 26, stiffness: 170, mass: 1, overshootClamping: true },
  pressScale: 0.97,
  /** idle "breathe" of the one tile that needs action next */
  breatheMs: 2600,
} as const;

/** System font scaling is respected up to this factor. */
export const maxFontScale = 1.3;
