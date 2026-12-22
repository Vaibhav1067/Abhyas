import type { HabitInput } from '@/domain/habits';

/**
 * One-tap habit suggestions. These are offered in the UI, not inserted,
 * so they are not a seed step.
 */
export const habitSuggestions: Pick<HabitInput, 'name' | 'icon' | 'type' | 'targetCount'>[] = [
  { name: 'No caffeine after 2 pm', icon: 'coffee', type: 'yes_no', targetCount: null },
  { name: 'Same wake-up time', icon: 'sun', type: 'yes_no', targetCount: null },
  { name: 'Sleep before 12', icon: 'moon', type: 'yes_no', targetCount: null },
  { name: 'Read 20 min', icon: 'book', type: 'duration', targetCount: 20 },
  { name: 'No phone first 30 min', icon: 'phone', type: 'yes_no', targetCount: null },
  { name: 'Stretch 10 min', icon: 'stretch', type: 'duration', targetCount: 10 },
];
