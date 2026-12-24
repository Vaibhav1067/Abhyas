import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { settingDefaults } from '@/domain/settings';
import { strings } from '@/strings';
import { addDays, dayKey } from '@/utils/dates';

import * as repo from './repo';
import { StartScreen } from './StartScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ dayId: 'push' }),
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/features/settings/repo', () => {
  const settings = { overload: { upperKg: 2.5, lowerKg: 5 } };
  return { useSettings: () => ({ settings }) };
});
jest.mock('./repo', () => ({
  useActivePlan: jest.fn(),
  useActiveWorkout: jest.fn(),
  previewWorkout: jest.fn(),
  startWorkout: jest.fn(() => 'w'),
}));

const t = strings.start;
const set = (p: Partial<repo.PlannedSet> = {}): repo.PlannedSet => ({
  weightKg: null,
  reps: null,
  perSide: false,
  addedOrAssistKg: null,
  durationSec: null,
  ...p,
});
const exercise = (
  name: string,
  type: string,
  sets: repo.PlannedSet[],
  supersetGroup: number | null = null,
): repo.PreviewExercise => ({ exerciseId: name, name, type, supersetGroup, restSec: 75, sets });

const useActivePlan = jest.mocked(repo.useActivePlan);
const useActiveWorkout = jest.mocked(repo.useActiveWorkout);
const previewWorkout = jest.mocked(repo.previewWorkout);
const startWorkout = jest.mocked(repo.startWorkout);

/** The plan with one "Push" day holding `n` exercises. */
const withPlan = (n: number, program: object = {}, id = 'push') =>
  useActivePlan.mockReturnValue({
    program: { startedDay: null, deloadEveryWeeks: null, ...program },
    days: [
      {
        id,
        name: 'Push',
        items: Array.from({ length: n }, () => ({ targetSets: 4, restSec: 75 })),
      },
    ],
    rotationIndex: 0,
    loaded: true,
  } as unknown as ReturnType<typeof repo.useActivePlan>);
const withRunning = (id: string | null) =>
  useActiveWorkout.mockReturnValue({
    workout: id ? { id } : null,
    loaded: true,
  } as unknown as ReturnType<typeof repo.useActiveWorkout>);

const bench = (n: number) =>
  exercise(
    'Bench',
    'weight_reps',
    Array.from({ length: n }, () => set({ weightKg: 60, reps: 8 })),
  );

beforeEach(() => {
  jest.clearAllMocks();
  startWorkout.mockReturnValue('w');
  withPlan(1);
  withRunning(null);
  previewWorkout.mockImplementation((_id, p) => [
    bench(p.effort === 'light' ? 3 : p.effort === 'hard' ? 5 : 4),
  ]);
});

it('shows the day, and changing the effort updates sets, lines and minutes', async () => {
  await render(<StartScreen />);
  expect(screen.getByText(/^Push/)).toBeTruthy();
  expect(screen.getByText('4 × 8 · 60 kg')).toBeTruthy();
  expect(screen.getByRole('radio', { name: t.efforts.normal, selected: true })).toBeTruthy();
  // 5 min to warm up + 4 × (45 + 75 s)
  expect(screen.getByLabelText('1 exercise · ~15 min, Sets 4')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText(t.efforts.light));
  expect(screen.getByText('3 × 8 · 60 kg')).toBeTruthy();
  expect(screen.getByLabelText('1 exercise · ~10 min, Sets 3')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText(t.efforts.hard));
  expect(screen.getByText('5 × 8 · 60 kg')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(t.begin));
  expect(startWorkout).toHaveBeenCalledWith('push', {
    overload: settingDefaults.overload,
    deload: false,
    effort: 'hard',
  });
});

it('every kind of exercise reads in its own units', async () => {
  previewWorkout.mockReturnValue([
    exercise('Never', 'weight_reps', [set({ reps: 10 }), set({ reps: 10 })]),
    exercise('Mixed', 'weight_reps', [
      set({ weightKg: 60, reps: 8 }),
      set({ weightKg: 62.5, reps: 6 }),
    ]),
    exercise('Push-up', 'bodyweight_reps', [set({ reps: 12 }), set({ reps: 12 })], 1),
    exercise('Dip', 'bodyweight_reps', [set({ reps: 8, addedOrAssistKg: 10 })], 1),
    exercise('Assisted', 'bodyweight_reps', [set({ reps: 6, addedOrAssistKg: -20 })]),
    exercise('Plank', 'duration', [set({ durationSec: 45 }), set({ durationSec: 45 })]),
    exercise('Hang', 'duration', [set()]),
  ]);
  await render(<StartScreen />);
  for (const line of [
    `2 × 10 · ${t.noWeight}`,
    '2 sets · top 62.5 × 6',
    'Superset A · 2 × 12 · Bodyweight',
    'Superset A · 1 × 8 · +10 kg',
    '1 × 6 · −20 kg',
    '2 × 45 s',
    '1 × timed',
  ])
    expect(screen.getByText(line)).toBeTruthy();
});

it('a double tap on Begin starts and opens one workout, in place of the preview', async () => {
  const view = await render(<StartScreen />);
  const begin = screen.getByLabelText(t.begin);
  await fireEvent.press(begin);
  await fireEvent.press(begin);
  // the live query then reports the workout it just started
  withRunning('w');
  await view.rerender(<StartScreen />);
  expect(startWorkout).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith('/train/workout');
  expect(router.push).not.toHaveBeenCalled();
});

it('goes straight to a workout that is already running', async () => {
  withRunning('other');
  await render(<StartScreen />);
  expect(router.replace).toHaveBeenCalledWith('/train/workout');
  expect(startWorkout).not.toHaveBeenCalled();
});

it('a deload week hides the effort and shows its note', async () => {
  // week 2 of a plan that deloads every second week
  withPlan(1, { startedDay: addDays(dayKey(), -7), deloadEveryWeeks: 2 });
  await render(<StartScreen />);
  expect(screen.queryByText(t.effort)).toBeNull();
  expect(screen.getByText(strings.train.deloadNote)).toBeTruthy();
  expect(previewWorkout).toHaveBeenCalledWith('push', expect.objectContaining({ deload: true }));
});

it('a day with no exercises offers to fill it or to start empty', async () => {
  withPlan(0);
  await render(<StartScreen />);
  expect(previewWorkout).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText(t.empty));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/train/day', params: { id: 'push' } });
  await fireEvent.press(screen.getByLabelText(t.beginEmpty));
  expect(startWorkout).toHaveBeenCalledTimes(1);
});

it('a day that left the split says so and goes back', async () => {
  withPlan(1, {}, 'other');
  await render(<StartScreen />);
  expect(screen.queryByLabelText(t.begin)).toBeNull();
  await fireEvent.press(screen.getByLabelText(t.gone));
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('survives a preview that cannot be read: Begin still works', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  previewWorkout.mockImplementation(() => {
    throw new Error('locked');
  });
  await render(<StartScreen />);
  expect(screen.getByLabelText('1 exercise · ~15 min, Sets 4')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(t.begin));
  expect(router.replace).toHaveBeenCalledWith('/train/workout');
  warn.mockRestore();
});
