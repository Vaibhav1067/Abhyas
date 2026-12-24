import {
  Barbell,
  Bed,
  Book,
  BowlFood,
  Brain,
  CheckCircle,
  Coffee,
  DeviceMobile,
  Drop,
  Heart,
  type Icon,
  Moon,
  MusicNotes,
  Notebook,
  PersonArmsSpread,
  PersonSimpleWalk,
  Pill,
  Sun,
  Tooth,
} from 'phosphor-react-native';

import type { ColorTokens } from '@/theme/tokens';

/** The curated icons; the key is what `habits.icon` stores. */
export const HABIT_ICONS = {
  check: CheckCircle,
  coffee: Coffee,
  sun: Sun,
  moon: Moon,
  bed: Bed,
  book: Book,
  phone: DeviceMobile,
  stretch: PersonArmsSpread,
  walk: PersonSimpleWalk,
  gym: Barbell,
  water: Drop,
  food: BowlFood,
  pill: Pill,
  tooth: Tooth,
  mind: Brain,
  journal: Notebook,
  music: MusicNotes,
  heart: Heart,
} satisfies Record<string, Icon>;
export type HabitIconKey = keyof typeof HABIT_ICONS;

/** Fill and text-on-fill per tone; the key is what `habits.tone` stores. */
export const HABIT_TONES = {
  habit: ['habitTile', 'onTile'],
  dsa: ['dsaTile', 'onTile'],
  session: ['sessionTile', 'onSession'],
  water: ['waterTile', 'onTile'],
  protein: ['proteinTile', 'onTile'],
  sticker: ['sticker', 'onSticker'],
} as const satisfies Record<string, readonly [keyof ColorTokens, keyof ColorTokens]>;
export type HabitToneKey = keyof typeof HABIT_TONES;

/** The full colour of each tone, for a small mark on a neutral tile. `onSticker` reads on them all. */
export const HABIT_MARKS = {
  habit: 'habit',
  dsa: 'dsa',
  session: 'session',
  water: 'waterSurface',
  protein: 'lava',
  sticker: 'sticker',
} as const satisfies Record<HabitToneKey, keyof ColorTokens>;

/** The stored key, or a default for none or one this version doesn't know (an imported backup). */
export const iconKey = (stored: string | null): HabitIconKey =>
  stored && stored in HABIT_ICONS ? (stored as HabitIconKey) : 'check';
export const toneKey = (stored: string | null): HabitToneKey =>
  stored && stored in HABIT_TONES ? (stored as HabitToneKey) : 'habit';
