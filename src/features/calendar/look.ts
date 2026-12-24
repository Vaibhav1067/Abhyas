import {
  Books,
  Briefcase,
  Buildings,
  GraduationCap,
  House,
  type Icon,
  Lightning,
} from 'phosphor-react-native';

import type { DayPart } from '@/domain/calendar';
import { EXAM_CATEGORY_ID } from '@/domain/tasks';
import type { ColorTokens } from '@/theme/tokens';

/** The colour of each part of a day, the one its tile has everywhere else. */
export const PART_TONES = {
  workout: 'session',
  protein: 'lava',
  dsa: 'dsa',
  habits: 'habit',
} as const satisfies Record<DayPart, keyof ColorTokens>;

/** The bundled categories by id (it survives a rename); one the user made has no icon here. */
export const CATEGORY_ICONS: Partial<Record<string, Icon>> = {
  [EXAM_CATEGORY_ID]: GraduationCap,
  'seed-category-academics': Books,
  'seed-category-internship': Briefcase,
  'seed-category-hackathon': Lightning,
  'seed-category-placement': Buildings,
  'seed-category-personal': House,
};

/** The page, in px: the ring's margin, the weekday letters, six equal weeks. */
const RING = 28;
export const LETTERS = 20;
export const WEEK = 48;
export const page = { ring: RING, height: RING + LETTERS + WEEK * 6 + 8, side: 8 } as const;
