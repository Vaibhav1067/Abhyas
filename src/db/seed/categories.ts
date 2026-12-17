import type { categories } from '../schema';

/** Default task categories (spec §7.6 + Exam for exam mode). Fixed ids keep re-seeding and backup merges stable. */
export const categorySeeds: (typeof categories.$inferInsert)[] = [
  { id: 'seed-category-academics', name: 'Academics', tone: 'dsa', sortOrder: 0 },
  { id: 'seed-category-internship', name: 'Internship', tone: 'session', sortOrder: 1 },
  { id: 'seed-category-hackathon', name: 'Hackathon', tone: 'accent', sortOrder: 2 },
  { id: 'seed-category-placement', name: 'Placement', tone: 'sticker', sortOrder: 3 },
  { id: 'seed-category-personal', name: 'Personal', tone: 'habit', sortOrder: 4 },
  { id: 'seed-category-exam', name: 'Exam', tone: 'alert', sortOrder: 5 },
];
