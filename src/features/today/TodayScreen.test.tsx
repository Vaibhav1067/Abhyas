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
jest.mock('@/features/insights/useDayScore', () => ({ useDayScore: () => ({ score: null }) }));
jest.mock('@/features/focus/components/FocusTile', () => ({ FocusTile: () => null }));
jest.mock('@/features/settings/repo', () => ({
  useSettings: jest.fn(),
  useProfile: () => ({ profile: { name: 'Vaibhav' }, loaded: true }),
  setSetting: jest.fn(),
}));
jest.mock('@/features/fuel/repo', () => ({
  useDayEntries: jest.fn(() => ({ entries: [], loaded: true })),
  useDayWater: () => 0,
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
  expect(screen.getByText('120 g of protein to go. One problem.')).toBeTruthy();
  expect(screen.getByText(/Vaibhav/)).toBeTruthy();
  expect(screen.getByText(t.day(1))).toBeTruthy();
  expect(screen.getByLabelText(strings.habits.empty)).toBeTruthy();
  expect(screen.getByLabelText(strings.tasks.empty.upcoming)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(new RegExp(strings.train.noSplit)));
  expect(router.push).toHaveBeenCalledWith('/settings/split');
  await fireEvent.press(screen.getByLabelText(t.insights));
  expect(router.push).toHaveBeenCalledWith('/insights');
});

it('Mochi sits at the foot of the board, keeps up with the clock, and can be switched off', async () => {
  const { mochi, mochiLabel } = strings.widgets;
  jest.useFakeTimers({ now: new Date(2026, 11, 22, 11, 59, 45) });
  const view = await render(<TodayScreen />);
  expect(screen.getByLabelText(mochiLabel(mochi.sleepy))).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(30_000));
  expect(screen.getByLabelText(mochiLabel(mochi.hello))).toBeTruthy();
  await view.unmount();

  withSettings({ mochiOnToday: false });
  await render(<TodayScreen />);
  expect(screen.queryByLabelText(/^Mochi/)).toBeNull();
  jest.useRealTimers();
});

it('modules that are off take their tiles, rows and streaks with them', async () => {
  const modules = { gym: false, protein: false, dsa: true, habits: false, deadlines: false };
  withSettings({ modules });
  await render(<TodayScreen />);
  expect(screen.getByText('One problem.')).toBeTruthy();
  expect(screen.getByText('DSA 0')).toBeTruthy();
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

it('begins the planned session, and resumes a running one without starting another', async () => {
  const day = { id: 'push', name: 'Push', kind: 'train', weekday: null, sortOrder: 0, items: [] };
  jest.mocked(train.useActivePlan).mockReturnValue({
    program: { mode: 'rotation', startedDay: null, deloadEveryWeeks: null },
    days: [day],
    rotationIndex: 0,
    loaded: true,
  } as unknown as ReturnType<typeof train.useActivePlan>);
  const view = await render(<TodayScreen />);
  expect(screen.getByText(/^Push day\./)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(new RegExp(t.beginSession)));
  expect(train.startWorkout).toHaveBeenCalledWith('push', expect.anything());
  await view.unmount();

  jest.mocked(train.useActiveWorkout).mockReturnValue({
    workout: { id: 'w' },
    loaded: true,
  } as unknown as ReturnType<typeof train.useActiveWorkout>);
  await render(<TodayScreen />);
  await fireEvent.press(screen.getByLabelText(new RegExp(t.resume)));
  expect(train.startWorkout).toHaveBeenCalledTimes(1);
  expect(router.push).toHaveBeenLastCalledWith('/train/workout');
});

it('ticks a habit, and keeps finished ones behind "1 done"', async () => {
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
  expect(screen.queryByLabelText(strings.habits.tick('Walk'))).toBeNull();
  await fireEvent.press(screen.getByLabelText(`${t.habitsDone(1)}, ${t.show}`));
  expect(screen.getByLabelText(strings.habits.tick('Walk'))).toBeTruthy();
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
