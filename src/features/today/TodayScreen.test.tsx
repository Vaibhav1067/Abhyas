import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { settingDefaults } from '@/domain/settings';
import * as fuel from '@/features/fuel/repo';
import * as habitsRepo from '@/features/habits/repo';
import * as settingsRepo from '@/features/settings/repo';
import * as train from '@/features/train/repo';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { dayKey } from '@/utils/dates';

import { TodayScreen } from './TodayScreen';

// every repo is empty: a brand-new user on day one
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@gorhom/bottom-sheet', () => ({ BottomSheetTextInput: () => null }));
jest.mock('@/ui/Sheet', () => ({ Sheet: () => null }));
jest.mock('@/ui/LavaFill', () => ({ LavaFill: () => null }));
jest.mock('@/ui/SummitMap', () => ({ SummitMap: () => null }));
jest.mock('./components/RitualMarbles', () => ({ RitualMarbles: () => null }));
jest.mock('./components/DotFire', () => ({ DotFire: () => null }));
jest.mock('./components/DotSky', () => ({ DotSky: () => null, useSkyPull: () => ({}) }));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/features/insights/useDayScore', () => ({ useDayScore: () => ({ score: null }) }));
jest.mock('@/features/focus/components/FocusTile', () => ({ FocusTile: () => null }));
jest.mock('@/features/settings/repo', () => ({
  useSettings: jest.fn(),
  setSetting: jest.fn(),
}));
jest.mock('@/features/fuel/repo', () => ({
  useDayEntries: jest.fn(() => ({ entries: [], loaded: true })),
  useDayWater: () => ({ ml: 0, loaded: true, fresh: true }),
  useGoalsOn: () => ({
    goalsOn: () => ({ proteinGoalG: 120, waterGoalMl: 3000 }),
    loaded: true,
  }),
  useProteinByDay: () => ({ totals: [], loaded: true }),
  logQuickFood: jest.fn(),
}));
jest.mock('@/features/code/repo', () => ({
  useLogs: () => ({ logs: [], loaded: true }),
  useDsaPlan: (today: string) => ({
    target: 200,
    targetDay: '2099-01-01',
    startDay: today,
    loaded: true,
  }),
  useRevisits: () => ({ items: [], loaded: true }),
}));
jest.mock('@/features/habits/repo', () => ({
  useHabits: jest.fn(() => ({ habits: [], loaded: true })),
  stepHabit: jest.fn(() => 1),
}));
jest.mock('@/features/tasks/repo', () => ({ useTasks: () => ({ tasks: [], loaded: true }) }));
jest.mock('@/features/train/repo', () => ({
  useActivePlan: jest.fn(() => ({ program: null, days: [], rotationIndex: 0, loaded: true })),
  useActiveWorkout: jest.fn(() => ({ workout: null, loaded: true })),
  useWorkoutsBetween: () => ({ list: [], loaded: true }),
  useDoneSets: () => [],
  ensureDayTemplates: jest.fn(),
  syncRotation: jest.fn(),
  startWorkout: jest.fn(() => 'w'),
}));

const t = strings.today;
const useSettings = jest.mocked(settingsRepo.useSettings);
const withSettings = (p: Partial<typeof settingDefaults> = {}) =>
  useSettings.mockReturnValue({ settings: { ...settingDefaults, ...p }, loaded: true });

beforeEach(() => {
  jest.clearAllMocks();
  withSettings();
});

it('a brand-new user sees a useful board', async () => {
  await render(<TodayScreen />);
  expect(screen.getByLabelText('120 g of protein to go.')).toBeTruthy();
  // nothing ahead: no tile that says so
  expect(screen.queryByText(t.ahead)).toBeNull();
  await fireEvent.press(screen.getByLabelText(strings.habits.add));
  expect(router.push).toHaveBeenCalledWith('/plan/habit-form');
  await fireEvent.press(screen.getByLabelText(new RegExp(strings.train.noSplit)));
  expect(router.push).toHaveBeenCalledWith('/settings/split');
  await fireEvent.press(screen.getByLabelText(t.insights));
  expect(router.push).toHaveBeenCalledWith('/insights');
});

it('Mochi sits at the foot of a board without the water tile, and can be switched off', async () => {
  const { mochi, mochiLabel } = strings.widgets;
  const todayLayout = { order: [], hidden: ['water'] };
  withSettings({ todayLayout });
  jest.useFakeTimers({ now: new Date(2026, 11, 22, 11, 59, 45) });
  const view = await render(<TodayScreen />);
  expect(screen.getByLabelText(mochiLabel(mochi.sleepy))).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(30_000));
  expect(screen.getByLabelText(mochiLabel(mochi.hello))).toBeTruthy();
  await view.unmount();

  withSettings({ todayLayout, mochiOnToday: false });
  await render(<TodayScreen />);
  expect(screen.queryByLabelText(/^Mochi/)).toBeNull();
  jest.useRealTimers();
});

it('modules that are off take their tiles, rows and streaks with them', async () => {
  const modules = { gym: false, protein: false, dsa: true, habits: false, deadlines: false };
  withSettings({ modules });
  await render(<TodayScreen />);
  expect(screen.getByLabelText('One problem.')).toBeTruthy();
  expect(screen.queryByText(/DSA 0/)).toBeNull();
  for (const gone of [t.protein, t.water, t.habits, t.ahead])
    expect(screen.queryByText(gone)).toBeNull();
  expect(train.ensureDayTemplates).not.toHaveBeenCalled();
});

it('everything hidden points to the setting', async () => {
  const order = ['protein', 'dsa', 'streak', 'session', 'rituals', 'water', 'habits', 'ahead'];
  withSettings({ todayLayout: { order: [], hidden: [...order, 'focus'] } });
  await render(<TodayScreen />);
  await fireEvent.press(screen.getByLabelText(t.allHidden));
  expect(router.push).toHaveBeenCalledWith('/settings/today');
});

it('only the rituals tile on, and nothing due: says so instead of "everything is hidden"', async () => {
  const hidden = ['protein', 'dsa', 'streak', 'session', 'water', 'habits', 'ahead', 'focus'];
  withSettings({ todayLayout: { order: [], hidden } });
  await render(<TodayScreen />);
  expect(screen.queryByLabelText(t.allHidden)).toBeNull();
  expect(screen.getByText(strings.habits.noneDue)).toBeTruthy();
});

it('previews the planned session, and resumes a running one without starting another', async () => {
  const day = { id: 'push', name: 'Push', kind: 'train', weekday: null, sortOrder: 0, items: [] };
  jest.mocked(train.useActivePlan).mockReturnValue({
    program: { mode: 'rotation', startedDay: null, deloadEveryWeeks: null },
    days: [day],
    rotationIndex: 0,
    loaded: true,
  } as unknown as ReturnType<typeof train.useActivePlan>);
  const view = await render(<TodayScreen />);
  expect(screen.getByLabelText('Push day.')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(new RegExp(t.beginSession)));
  expect(router.navigate).toHaveBeenCalledWith({
    pathname: '/train/start',
    params: { dayId: 'push' },
  });
  await view.unmount();

  jest.mocked(train.useActiveWorkout).mockReturnValue({
    workout: { id: 'w' },
    loaded: true,
  } as unknown as ReturnType<typeof train.useActiveWorkout>);
  await render(<TodayScreen />);
  await fireEvent.press(screen.getByLabelText(new RegExp(t.resume)));
  expect(train.startWorkout).not.toHaveBeenCalled();
  expect(router.push).toHaveBeenLastCalledWith('/train/workout');
});

it('lists the habits still to do; a tick is one tap and can be taken back', async () => {
  const habit = (id: string, done: boolean) => ({
    id,
    name: id,
    icon: 'book',
    tone: 'habit',
    type: 'yes_no',
    targetCount: null,
    schedule: { kind: 'daily' },
    isHabitOfWeek: false,
    archived: false,
    createdAt: 0,
    values: new Map<string, number>(done ? [[dayKey(), 1]] : []),
  });
  jest.mocked(habitsRepo.useHabits).mockReturnValue({
    habits: [habit('Read', false), habit('Walk', true)],
    loaded: true,
  } as unknown as ReturnType<typeof habitsRepo.useHabits>);
  await render(<TodayScreen />);
  expect(screen.getByText(t.rituals(1, 2))).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(strings.habits.tick('Read')));
  expect(habitsRepo.stepHabit).toHaveBeenCalledWith('Read', dayKey(), 1, 1);
  expect(screen.queryByText('Walk')).toBeNull();
  await fireEvent.press(screen.getByLabelText(strings.fuel.undo));
  expect(habitsRepo.stepHabit).toHaveBeenLastCalledWith('Read', dayKey(), -1, 1);
  await fireEvent.press(screen.getByLabelText('Read'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/plan/habit', params: { id: 'Read' } });
  expect(fuel.logQuickFood).not.toHaveBeenCalled();
});

it('crossing the protein goal slaps the sticker on once', async () => {
  const eat = (...grams: number[]) =>
    jest.mocked(fuel.useDayEntries).mockReturnValue({
      entries: grams.map((proteinG) => ({ day: dayKey(), proteinG })),
      loaded: true,
    } as unknown as ReturnType<typeof fuel.useDayEntries>);
  const success = jest.spyOn(haptics, 'success');
  const sticker = () =>
    screen.queryByText(strings.stickers.goalMet, { includeHiddenElements: true });
  jest.useFakeTimers();
  eat(90);
  const view = await render(<TodayScreen />);
  expect(sticker()).toBeNull();
  // 119.6 of 120 g reads as 120, so it counts
  eat(90, 29.6);
  await view.rerender(<TodayScreen />);
  await act(async () => jest.runOnlyPendingTimers());
  expect(sticker()).toBeTruthy();
  expect(screen.getByLabelText(new RegExp(`120 .*${strings.stickers.goalMet}`))).toBeTruthy();
  expect(success).toHaveBeenCalledTimes(1);
  await view.unmount();

  // opened again: already there, no second haptic
  await render(<TodayScreen />);
  await act(async () => jest.runOnlyPendingTimers());
  expect(sticker()).toBeTruthy();
  expect(success).toHaveBeenCalledTimes(1);
  jest.useRealTimers();
});

it('nothing left to tick: the list goes, the marbles stay', async () => {
  const done = { type: 'yes_no', schedule: { kind: 'daily' }, archived: false, createdAt: 0 };
  jest.mocked(habitsRepo.useHabits).mockReturnValue({
    habits: [{ id: 'a', name: 'Walk', ...done, values: new Map([[dayKey(), 1]]) }],
    loaded: true,
  } as unknown as ReturnType<typeof habitsRepo.useHabits>);
  await render(<TodayScreen />);
  expect(screen.getByText(t.rituals(1, 1))).toBeTruthy();
  expect(screen.queryByText(t.habits)).toBeNull();
});
