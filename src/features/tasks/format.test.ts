import { countdown, type TaskLite } from '@/domain/tasks';

import { countdownText, taskSubtitle, toneOf } from './format';

const NOW = new Date(2026, 11, 22, 18, 0).getTime();
const task = (p: Partial<TaskLite>, extra = {}) => ({
  categoryId: null,
  dueDay: null,
  dueTime: null,
  priority: 'med' as const,
  isDeadline: false,
  completedAt: null,
  createdAt: 0,
  category: null,
  subtasks: [],
  ...p,
  ...extra,
});

it.each<[string, string | null, string]>([
  ['2026-12-25', null, '3 days left'],
  ['2026-12-25', '17:00', '3 days left'],
  ['2026-12-23', null, '1 day left'],
  ['2026-12-23', '17:00', '23 h left'], // under 24 h: hours, even across midnight
  ['2026-12-22', null, 'Due today'],
  ['2026-12-22', '18:30', '30 min left'],
  ['2026-12-22', '16:00', '2 h late'],
  ['2026-12-21', '20:00', '22 h late'],
  ['2026-12-20', null, '2 days late'],
])('counts down to %s %s as "%s"', (dueDay, dueTime, text) => {
  const c = countdown({ dueDay, dueTime }, NOW);
  expect(c && countdownText(c)).toBe(text);
});

describe('taskSubtitle', () => {
  it('describes a plain task by day, and a deadline by its countdown too', () => {
    const due = { dueDay: '2026-12-23', priority: 'high' as const };
    const extra = { category: { name: 'Academics' }, subtasks: [{ done: true }, { done: false }] };
    expect(taskSubtitle(task(due, extra), NOW)).toBe(
      'Tomorrow · Academics · High priority · 1/2 steps',
    );
    expect(taskSubtitle(task({ ...due, isDeadline: true }), NOW, { day: false })).toBe(
      '1 day left · High priority',
    );
    expect(taskSubtitle(task({}), NOW)).toBe('');
  });

  it('shows or hides the time left on request, but never that it is late', () => {
    const due = { dueDay: '2026-12-25' };
    expect(taskSubtitle(task(due), NOW, { day: false, countdown: true })).toBe('3 days left');
    const quiet = { day: false, countdown: false };
    expect(taskSubtitle(task({ ...due, isDeadline: true }), NOW, quiet)).toBe('');
    expect(taskSubtitle(task({ dueDay: '2026-12-21' }), NOW, quiet)).toBe('1 day late');
  });

  it('says how late, and when it was finished', () => {
    expect(taskSubtitle(task({ dueDay: '2026-12-21' }), NOW)).toBe('1 day late · Yesterday');
    expect(taskSubtitle(task({ dueDay: '2026-12-21', completedAt: NOW }), NOW)).toBe(
      'Done · Today',
    );
  });
});

it('ignores a tone it does not know', () => {
  expect(toneOf({ tone: 'dsa' })).toBe('dsa');
  expect(toneOf({ tone: 'bogus' })).toBeUndefined();
  expect(toneOf(null)).toBeUndefined();
});
