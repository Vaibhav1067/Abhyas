import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';

import type { ReceiptLine } from '@/domain/receipt';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';

import * as repo from '../repo';
import { SummaryScreen } from '../SummaryScreen';
import { Receipt } from './Receipt';

// router is faked, so no ThemeProvider (it needs the real one): the theme defaults to Paper
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({ id: 'w' })),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../repo', () => ({
  useWorkout: jest.fn(),
  useDayTemplate: jest.fn(),
  setWorkoutMeta: jest.fn(),
}));

jest.mock('@/services/haptics', () => ({
  haptics: { selection: jest.fn(), tap: jest.fn(), success: jest.fn() },
}));

const line = (id: string, p: Partial<ReceiptLine> = {}): ReceiptLine => ({
  id,
  name: id,
  detail: '4 × 8 · 60 kg',
  volumeKg: 1920,
  isPr: false,
  sets: 4,
  muscle: 'chest',
  ...p,
});
const at = (h: number, m: number) => new Date(2026, 11, 22, h, m).getTime();
const base = {
  dayName: 'Push',
  startedAt: at(18, 5),
  endedAt: at(19, 2),
  minutes: 57,
  volumeKg: 1920,
  lines: [line('Bench press')],
  print: true,
};
const labels = () =>
  screen
    .getAllByLabelText(/./)
    .map((n) => n.props.accessibilityLabel as string)
    .filter((l) => l !== strings.stickers.newBest);
const layout = () =>
  fireEvent(screen.getByTestId('receipt-paper'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 312, height: 500 } },
  });

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('reads top to bottom, one stop per line, records included', async () => {
  await render(
    <Receipt
      {...base}
      volumeKg={2440}
      lines={[
        line('Bench press', { isPr: true }),
        line('Dip', { detail: '4 × 13 · +10 kg', volumeKg: 520 }),
        line('Plank', { detail: '3 × 45 s', volumeKg: null, sets: 3, muscle: 'core' }),
      ]}
    />,
  );
  expect(labels()).toEqual([
    'Workout receipt, Abhyās, Push, Tue 22 Dec 2026, 18:05 – 19:02',
    'Bench press, 4 × 8 · 60 kg, 1920 kg, new best',
    'Dip, 4 × 13 · +10 kg, 520 kg',
    'Plank, 3 × 45 s',
    'Total, 2440 kg',
    'Minutes, 57',
    'Sets, 11',
    'Muscles, Chest · Core',
  ]);
});

it('no volume: the sets are the total, and no line says kg', async () => {
  await render(
    <Receipt
      {...base}
      dayName={null}
      volumeKg={0}
      lines={[line('Plank', { detail: '3 × 45 s', volumeKg: null, sets: 3 })]}
    />,
  );
  expect(labels()).toContain('Sets, 3');
  expect(labels().filter((l) => l.startsWith('Sets'))).toHaveLength(1);
  expect(labels()[0]).toContain(strings.receipt.emptyWorkout);
  expect(labels().join()).not.toMatch(/kg|Total/);
});

it('nothing logged says so', async () => {
  await render(<Receipt {...base} volumeKg={0} lines={[]} />);
  expect(screen.getByText(strings.receipt.nothing)).toBeTruthy();
  expect(labels().join()).not.toMatch(/Sets|Total|Muscles/);
});

describe('printing', () => {
  const feeds = () => jest.mocked(haptics.selection).mock.calls.length;

  it('starts once laid out, ends, and never starts again', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(false);
    const view = await render(<Receipt {...base} />);
    await act(async () => jest.advanceTimersByTime(5000));
    expect(feeds()).toBe(0);

    await layout();
    await act(async () => jest.advanceTimersByTime(5000));
    const printed = feeds();
    expect(printed).toBeGreaterThan(0);
    expect(haptics.tap).toHaveBeenCalledTimes(1);

    // energy or notes saved: new props, maybe a new layout
    await view.rerender(<Receipt {...base} lines={[line('Bench press')]} />);
    await layout();
    await act(async () => jest.advanceTimersByTime(5000));
    expect(feeds()).toBe(printed);
  });

  it('stops buzzing when the screen is left', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(false);
    const view = await render(<Receipt {...base} />);
    await layout();
    await view.unmount();
    jest.advanceTimersByTime(5000);
    expect(feeds()).toBe(0);
  });

  it.each([
    ['an old receipt', false, false],
    ['reduce motion', true, true],
  ])('%s is simply there', async (_name, print, reduce) => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(reduce);
    await render(<Receipt {...base} print={print} />);
    await layout();
    await act(async () => jest.advanceTimersByTime(5000));
    expect(feeds()).toBe(0);
    expect(screen.getByTestId('receipt-paper')).toHaveStyle({ transform: [{ translateY: 0 }] });
  });
});

describe('on the summary screen', () => {
  const useWorkout = jest.mocked(repo.useWorkout);
  const useDayTemplate = jest.mocked(repo.useDayTemplate);
  type View = ReturnType<typeof repo.useWorkout>;
  const workout = (energy: number | null, endedAt: number) =>
    ({
      id: 'w',
      programDayId: 'd',
      startedAt: endedAt - 57 * 60_000,
      endedAt,
      energy,
      notes: null,
    }) as View['workout'];
  const exercises = [
    {
      id: 'e',
      exercise: { name: 'Bench press', type: 'weight_reps', primaryMuscle: 'chest' },
      sets: [{ setType: 'normal', weightKg: 60, reps: 8, perSide: false, completed: true }],
    },
  ] as View['exercises'];
  const feeds = () => jest.mocked(haptics.selection).mock.calls.length;
  const settle = () => act(async () => jest.advanceTimersByTime(5000));

  beforeEach(() => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(false);
    useDayTemplate.mockReturnValue({
      day: { name: 'Push' },
      items: [],
      loaded: true,
    } as unknown as ReturnType<typeof repo.useDayTemplate>);
  });

  it('waits for the sets and the day, prints once, and stays put when energy is saved', async () => {
    const now = Date.now();
    useWorkout.mockReturnValue({ workout: workout(null, now), exercises: [], loaded: false });
    const view = await render(<SummaryScreen />);
    expect(screen.queryByTestId('receipt-paper')).toBeNull();

    useWorkout.mockReturnValue({ workout: workout(null, now), exercises, loaded: true });
    await view.rerender(<SummaryScreen />);
    expect(labels()).toContain('Bench press, 1 × 8 · 60 kg, 480 kg');
    expect(labels()[0]).toContain('Push');
    await layout();
    await settle();
    const printed = feeds();
    expect(printed).toBeGreaterThan(0);

    await fireEvent.press(screen.getByLabelText(strings.summary.energyLevel(4)));
    expect(repo.setWorkoutMeta).toHaveBeenCalledWith('w', { energy: 4 });
    useWorkout.mockReturnValue({ workout: workout(4, now), exercises, loaded: true });
    await view.rerender(<SummaryScreen />);
    await layout();
    await settle();
    expect(feeds()).toBe(printed);
  });

  it('an old summary does not print again', async () => {
    const old = workout(null, Date.now() - 86_400_000);
    useWorkout.mockReturnValue({ workout: old, exercises, loaded: true });
    await render(<SummaryScreen />);
    await layout();
    await settle();
    expect(feeds()).toBe(0);
  });
});
