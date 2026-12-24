import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import type { CalendarData } from '@/domain/calendar';
import { settingDefaults } from '@/domain/settings';
import { EXAM_CATEGORY_ID } from '@/domain/tasks';
import { useCalendar } from '@/features/calendar/repo';
import * as habitsRepo from '@/features/habits/repo';
import { setTaskDone, type TaskRow } from '@/features/tasks/repo';
import { strings } from '@/strings';
import type { DayKey } from '@/utils/dates';

import { PlanScreen } from './PlanScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-gesture-handler', () => {
  const pan: object = new Proxy({}, { get: () => () => pan });
  return {
    Gesture: { Pan: () => pan },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  };
});
jest.mock('@/features/calendar/components/PageRoll', () => ({ PageRoll: () => null }));
jest.mock('@/features/calendar/repo', () => ({ useCalendar: jest.fn() }));
jest.mock('@/features/settings/repo', () => ({ useSettings: jest.fn() }));
jest.mock('@/features/focus/repo', () => ({ useFocusMinutes: () => ({ byDay: new Map() }) }));
jest.mock('@/features/tasks/repo', () => ({ setTaskDone: jest.fn(), setTasksDeleted: jest.fn() }));
jest.mock('@/features/habits/repo', () => ({
  useHabits: jest.fn(),
  stepHabit: jest.fn(() => 1),
  saveHabit: jest.fn(),
}));

const s = strings.plan;
const TODAY = '2026-12-23'; // a Wednesday
const settings = jest.requireMock('@/features/settings/repo').useSettings as jest.Mock;

const task = (id: string, p: Partial<TaskRow> = {}): TaskRow => ({
  id,
  title: id,
  notes: null,
  categoryId: null,
  dueDay: null,
  dueTime: null,
  priority: 'med',
  isDeadline: false,
  link: null,
  completedAt: null,
  sortOrder: 0,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  category: null,
  subtasks: [],
  ...p,
});
const exam = task('OS paper', { categoryId: EXAM_CATEGORY_ID, dueDay: '2026-12-30' });

const habit = (id: string, days: DayKey[]): habitsRepo.HabitRow => ({
  id,
  name: id,
  icon: null,
  tone: null,
  type: 'yes_no',
  targetCount: null,
  schedule: { kind: 'daily' },
  reminderTime: null,
  isHabitOfWeek: false,
  archived: false,
  sortOrder: 0,
  createdAt: new Date(2026, 11, 1).getTime(),
  updatedAt: 0,
  values: new Map(days.map((d) => [d, 1])),
});

function setup(p: Partial<CalendarData<TaskRow>> = {}, habits: habitsRepo.HabitRow[] = []) {
  const modules = p.modules ?? settingDefaults.modules;
  settings.mockReturnValue({ settings: { ...settingDefaults, modules }, loaded: true });
  jest.mocked(habitsRepo.useHabits).mockReturnValue({ habits, loaded: true });
  jest.mocked(useCalendar).mockReturnValue({
    today: TODAY,
    modules,
    goalsOn: () => ({ proteinGoalG: 120, waterGoalMl: 3000, dsaTarget: 200 }),
    protein: new Map(),
    sessions: new Map(),
    solves: new Map(),
    solvedPerDay: new Map(),
    solvedBefore: 0,
    dsaTargetDay: '2027-05-01',
    habits: [],
    program: {
      mode: 'fixed_weekdays',
      days: [{ id: 'd4', name: 'Pull', kind: 'workout', weekday: 4, sortOrder: 0 }],
      rotationIndex: 0,
      startedDay: null,
    },
    overrides: {},
    tasks: [],
    ...p,
  });
}

const press = (label: string | RegExp) => fireEvent.press(screen.getByLabelText(label));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date(2026, 11, 23, 10) });
});
afterEach(() => jest.useRealTimers());

describe('the calendar', () => {
  const past = '2026-12-14';
  const lived: Partial<CalendarData<TaskRow>> = {
    protein: new Map([[past, 124]]),
    sessions: new Map([[past, [{ id: 'w1', name: 'Push', minutes: 52 }]]]),
    solves: new Map([
      [
        past,
        [
          { logId: 'l1', title: 'Two Sum' },
          { logId: 'l2', title: 'LRU Cache' },
        ],
      ],
    ]),
    solvedPerDay: new Map([[past, 2]]),
  };

  it('counts the full days and tells about the one you tap', async () => {
    setup(lived);
    await render(<PlanScreen />);
    expect(screen.getByLabelText('1 full day in December')).toBeTruthy();
    await press(/^Mon 14 Dec, full day/);
    await press(/^Push/);
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/train/detail',
      params: { id: 'w1' },
    });
    await press(/^Two Sum, LRU Cache/);
    expect(router.push).toHaveBeenLastCalledWith('/code/logs');
    expect(screen.getByText('124 of 120 g')).toBeTruthy();
    // nothing to plan on a day gone by
    expect(screen.queryByLabelText(strings.tasks.add)).toBeNull();
    await press(/^Tue 15 Dec/);
    expect(screen.getByText(s.nothingLogged)).toBeTruthy();
  });

  it('opens on today, with what comes next when nothing is due', async () => {
    setup({ tasks: [exam] });
    await render(<PlanScreen />);
    expect(screen.getByText(s.nothingDue)).toBeTruthy();
    expect(screen.getByText(s.next)).toBeTruthy();
    expect(screen.getByText(/7 days left/)).toBeTruthy();
    await press(strings.tasks.tick('OS paper'));
    expect(setTaskDone).toHaveBeenCalledWith('OS paper', true);
  });

  it('a coming day: its exam, its workout, and a task added for that date', async () => {
    setup({ tasks: [exam, task('Lab file', { dueDay: '2026-12-24' })] });
    await render(<PlanScreen />);
    await press(/^Wed 30 Dec, 1 due/);
    expect(screen.getByText(s.inDays(7))).toBeTruthy();
    expect(screen.getByText('OS paper')).toBeTruthy();
    await press(/^Thu 24 Dec, 1 due, Pull planned/);
    await press(/^Pull/);
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/train/day', params: { id: 'd4' } });
    await press(strings.tasks.add);
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/plan/task',
      params: { day: '2026-12-24' },
    });
  });

  it('turns to another month and back', async () => {
    setup({ tasks: [exam, task('Fees', { dueDay: '2027-01-07', isDeadline: true })] });
    await render(<PlanScreen />);
    expect(screen.queryByLabelText(s.backToToday)).toBeNull();
    await press(strings.habits.nextMonth);
    expect(screen.getByLabelText('1 due in January')).toBeTruthy();
    // opens on its first day with something due
    expect(screen.getByText('Fees')).toBeTruthy();
    expect(screen.queryByLabelText(/^Wed 30 Dec/)).toBeNull();
    await press(s.backToToday);
    expect(screen.getByLabelText('0 full days in December')).toBeTruthy();
    await press(strings.habits.prevMonth);
    await press(strings.habits.prevMonth);
    expect(screen.getByLabelText('0 full days in October')).toBeTruthy();
  });

  it('shows plain numbers while loading', async () => {
    setup();
    jest.mocked(useCalendar).mockReturnValue(null);
    await render(<PlanScreen />);
    expect(screen.getByLabelText('Mon 14 Dec')).toBeTruthy();
  });

  it('has no tasks when deadlines are off', async () => {
    setup({ modules: { ...settingDefaults.modules, deadlines: false }, tasks: [exam] });
    await render(<PlanScreen />);
    expect(screen.queryByLabelText(strings.tasks.add)).toBeNull();
    expect(screen.queryByText('OS paper')).toBeNull();
  });
});

describe('habits', () => {
  it('lists what is left and folds what is done', async () => {
    setup({}, [habit('Read', []), habit('Stretch', [TODAY])]);
    await render(<PlanScreen />);
    expect(screen.queryByText('Stretch')).toBeNull();
    await press(strings.habits.tick('Read'));
    expect(habitsRepo.stepHabit).toHaveBeenCalledWith('Read', TODAY, 1, 1);
    await press(/^1 done/);
    expect(screen.getByText('Stretch')).toBeTruthy();
  });

  it('starts with suggestions', async () => {
    setup();
    await render(<PlanScreen />);
    await fireEvent.press(screen.getByText(strings.habits.add));
    expect(router.push).toHaveBeenCalledWith('/plan/habit-form');
  });
});

it('the focus tile is quiet until there is something to say', async () => {
  setup();
  await render(<PlanScreen />);
  expect(screen.queryByText(strings.focus.minToday)).toBeNull();
  await press(strings.focus.start);
  expect(router.push).toHaveBeenCalledWith('/plan/focus');
});
