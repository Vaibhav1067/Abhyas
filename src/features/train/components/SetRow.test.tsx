import { fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';
import { ThemeProvider } from '@/theme/ThemeProvider';

import { SetRow, type SetRowSet } from './SetRow';

const base: SetRowSet = {
  setType: 'normal',
  weightKg: 62.5,
  perSide: false,
  addedOrAssistKg: null,
  reps: 8,
  durationSec: null,
  rpe: null,
  completed: false,
  isPrWeight: false,
  isPrE1rm: false,
  isPrReps: false,
};

/** The set row of the live workout (spec §13). */
async function renderRow(set: Partial<SetRowSet> = {}, type = 'weight_reps') {
  const handlers = { onTick: jest.fn(), onEdit: jest.fn(), onCycleType: jest.fn() };
  await render(
    <ThemeProvider>
      <SetRow label="1" set={{ ...base, ...set }} type={type} previous="60 × 10" {...handlers} />
    </ThemeProvider>,
  );
  return handlers;
}

describe('SetRow', () => {
  it('reads as one line beside last time, and ticks', async () => {
    const h = await renderRow();
    expect(screen.getByText('62.5 kg × 8')).toBeTruthy();
    expect(screen.getByText('last 60 × 10')).toBeTruthy();
    expect(screen.queryByText(/RPE/)).toBeNull();
    await fireEvent.press(screen.getByLabelText('Log set 1, 62.5 kg, 8 reps'));
    expect(h.onTick).toHaveBeenCalledTimes(1);
  });

  it('opens the editor from the values and cycles the set type from the number', async () => {
    const h = await renderRow();
    await fireEvent.press(screen.getByLabelText('Edit set 1, 62.5 kg, 8 reps, last 60 × 10'));
    expect(h.onEdit).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText(/^Set 1, Working$/));
    expect(h.onCycleType).toHaveBeenCalledTimes(1);
  });

  it('leaves out last time when it was the same or the set is done, and shows an RPE that is given', async () => {
    await renderRow({ weightKg: 60, reps: 10, rpe: 8 });
    expect(screen.queryByText(/^last/)).toBeNull();
    expect(screen.getByText('RPE 8')).toBeTruthy();
    await renderRow({ completed: true });
    expect(screen.queryByText(/^last/)).toBeNull();
  });

  it('a done set reads as done; a record earns the sticker', async () => {
    await renderRow({ completed: true, isPrWeight: true });
    expect(screen.getByLabelText('Undo set 1, 62.5 kg, 8 reps').props.accessibilityState).toEqual({
      checked: true,
    });
    expect(screen.getByLabelText(strings.stickers.newBest)).toBeTruthy();
  });

  it('no sticker before the set is ticked', async () => {
    await renderRow({ isPrWeight: true });
    expect(screen.queryByLabelText(strings.stickers.newBest)).toBeNull();
  });

  it('bodyweight shows added or assisted kg; timed shows seconds', async () => {
    await renderRow({ weightKg: null, addedOrAssistKg: -20 }, 'bodyweight_reps');
    expect(screen.getByText('−20 kg × 8')).toBeTruthy();
    await renderRow({ weightKg: null, reps: null, durationSec: 45 }, 'duration');
    expect(screen.getByText('45 s')).toBeTruthy();
    await renderRow({ weightKg: null, reps: null });
    expect(screen.getByText('–')).toBeTruthy();
  });
});
