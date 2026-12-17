import type { habits } from '../schema';

/**
 * One-tap habit suggestions (filled in Milestone 6). These are offered in the UI, not inserted,
 * so they are not a seed step.
 */
export const habitSuggestions: (typeof habits.$inferInsert)[] = [];
