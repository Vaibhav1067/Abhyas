import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { strings } from '@/strings';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { addDays, type DayKey, parseDay } from '@/utils/dates';

import type { HabitRow as Habit } from '../repo';
import { HabitRow } from './HabitRow';

const s = strings.habits;
const TODAY = '2026-12-16';
const back = (n: number) => addDays(TODAY, -n);

const habit = (days: DayKey[], p: Partial<Habit> = {}): Habit => ({
  id: 'h',
  name: 'Read',
  icon: 'book',
  tone: 'habit',
  type: 'yes_no',
  targetCount: null,
  schedule: { kind: 'daily' },
  reminderTime: null,
  isHabitOfWeek: false,
  archived: false,
  sortOrder: 0,
  createdAt: parseDay(back(10)).getTime(),
  updatedAt: 0,
  values: new Map(days.map((d) => [d, 1])),
  ...p,
});

/** Keeps today's value the way the db would. */
function Harness({ initial }: { initial: Habit }) {
  const [h, setH] = useState(initial);
  return (
    <ThemeProvider>
      <HabitRow
        habit={h}
        today={TODAY}
        freezes={2}
        onOpen={() => {}}
        onStep={(by) =>
          setH((x) => {
            const values = new Map(x.values);
            values.set(TODAY, Math.max(0, (values.get(TODAY) ?? 0) + by));
            return { ...x, values };
          })
        }
      />
    </ThemeProvider>
  );
}

/** Habit tick → streak update (spec §13). */
describe('HabitRow', () => {
  it('a tick extends the streak, a second tick undoes it', async () => {
    await render(<Harness initial={habit([back(2), back(1)])} />);
    expect(screen.getByText(s.streakDays(2))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(s.tick('Read')));
    expect(screen.getByText(s.streakDays(3))).toBeTruthy();
    expect(screen.getByLabelText(s.tick('Read')).props.accessibilityState).toMatchObject({
      checked: true,
    });
    await fireEvent.press(screen.getByLabelText(s.tick('Read')));
    expect(screen.getByText(s.streakDays(2))).toBeTruthy();
  });

  it('unticks in one go when the value is left over from a count', async () => {
    const values = new Map([[TODAY, 8]]);
    await render(<Harness initial={habit([], { values })} />);
    await fireEvent.press(screen.getByLabelText(s.tick('Read')));
    expect(screen.getByText(s.streakDays(0))).toBeTruthy();
  });

  it('says when a freeze holds the streak, until today is done', async () => {
    await render(<Harness initial={habit([back(3), back(2)])} />);
    expect(screen.getByLabelText(new RegExp(s.heldShort))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(s.tick('Read')));
    expect(screen.queryByLabelText(new RegExp(s.heldShort))).toBeNull();
    expect(screen.getByText(s.streakDays(3))).toBeTruthy();
  });

  it('minutes step up to done, and − takes a step back', async () => {
    await render(<Harness initial={habit([], { type: 'duration', targetCount: 10 })} />);
    const plus = s.plus('Read', '5 min');
    const minus = s.minus('Read', '5 min');
    expect(screen.queryByLabelText(minus)).toBeNull();
    await fireEvent.press(screen.getByLabelText(plus));
    await fireEvent.press(screen.getByLabelText(plus));
    expect(screen.getByLabelText(s.done('Read'))).toBeTruthy();
    expect(screen.getByText(`${s.progress(10, 10, 'min')} · ${s.streakDays(1)}`)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(minus));
    expect(screen.getByLabelText(plus)).toBeTruthy();
  });
});
