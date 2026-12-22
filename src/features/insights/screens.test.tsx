import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import type { DailyData } from '@/domain/insights';
import { settingDefaults } from '@/domain/settings';
import { strings } from '@/strings';
import { addDays, dayKey, weekStart } from '@/utils/dates';

import { changeText } from './format';
import { InsightsScreen } from './InsightsScreen';
import * as repo from './repo';
import { ReviewScreen } from './ReviewScreen';
import { useDayScore } from './useDayScore';

// router is faked, so no ThemeProvider (it needs the real one): the theme defaults to Paper
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));
// needs the native worklets runtime
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/ui/LineChart', () => ({ LineChart: () => null }));
jest.mock('@/ui/BarChart', () => ({ BarChart: () => null }));
jest.mock('@/ui/Sheet', () => ({ Sheet: () => null }));
jest.mock('@/features/settings/repo', () => ({ useSettings: jest.fn() }));
jest.mock('./useDayScore', () => ({ useDayScore: jest.fn() }));
jest.mock('./repo', () => ({
  useDailyData: jest.fn(),
  useTargets: jest.fn(),
  useReviews: jest.fn(),
  saveReview: jest.fn(),
}));

const mocked = jest.mocked(repo);
const today = dayKey();
const week = weekStart(today);
const r = strings.review;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(jest.requireMock('@/features/settings/repo').useSettings).mockReturnValue({
    settings: settingDefaults,
    loaded: true,
  });
  const data: DailyData = {
    protein: new Map([[today, 96]]),
    workouts: new Map([[today, 1]]),
    volume: new Map([[today, 5200]]),
    solved: new Map([[today, 2]]),
    habits: new Map([[today, { done: 3, of: 3 }]]),
    focus: new Map(),
  };
  mocked.useDailyData.mockReturnValue({ data, loaded: true });
  mocked.useTargets.mockReturnValue({
    on: () => ({ proteinGoalG: 120, waterGoalMl: 3000, dsaTarget: 200 }),
    firstDay: addDays(today, -60),
    loaded: true,
  });
  mocked.useReviews.mockReturnValue({ reviews: [], loaded: true });
});
afterEach(() => jest.useRealTimers());

describe('ReviewScreen', () => {
  it('saves shortly after typing stops, with the numbers of the week', async () => {
    await render(<ReviewScreen />);
    await fireEvent.changeText(screen.getByLabelText(r.prompts.wentWell), 'Slept well');
    expect(repo.saveReview).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1000));
    expect(repo.saveReview).toHaveBeenCalledTimes(1);
    expect(repo.saveReview).toHaveBeenCalledWith(
      week,
      { wentWell: 'Slept well', gotInWay: '', changeNext: '' },
      expect.objectContaining({ solved: 2, workouts: 1 }),
    );
  });

  it('saves what was just typed when the screen closes, and nothing if nothing was typed', async () => {
    const first = await render(<ReviewScreen />);
    await fireEvent.changeText(screen.getByLabelText(r.prompts.changeNext), 'Walk');
    await first.unmount();
    expect(repo.saveReview).toHaveBeenCalledTimes(1);
    const second = await render(<ReviewScreen />);
    await second.unmount();
    expect(repo.saveReview).toHaveBeenCalledTimes(1);
  });

  it('keeps the saved numbers of a week that is over, even when the answers are retyped', async () => {
    const past = addDays(week, -7);
    jest.mocked(useLocalSearchParams).mockReturnValue({ week: past });
    const review: repo.ReviewRow = {
      id: 'r',
      weekStartDay: past,
      wentWell: 'Old',
      gotInWay: null,
      changeNext: null,
      metricsSnapshot: { workouts: 9 },
      createdAt: 0,
      updatedAt: 0,
    };
    mocked.useReviews.mockReturnValue({ reviews: [review], loaded: true });
    const view = await render(<ReviewScreen />);
    const field = () => screen.getByLabelText(r.prompts.wentWell);
    await fireEvent.changeText(field(), '');
    await act(async () => jest.advanceTimersByTime(1000));
    mocked.useReviews.mockReturnValue({ reviews: [], loaded: true });
    await view.rerender(<ReviewScreen />);
    await fireEvent.changeText(field(), 'New');
    await act(async () => jest.advanceTimersByTime(1000));
    expect(repo.saveReview).toHaveBeenCalledTimes(2);
    expect(repo.saveReview).toHaveBeenLastCalledWith(
      past,
      expect.objectContaining({ wentWell: 'New' }),
      { workouts: 9 },
    );
    jest.mocked(useLocalSearchParams).mockReturnValue({});
  });

  it('opens the week in the link', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValueOnce({ week: addDays(week, -7) });
    await render(<ReviewScreen />);
    await fireEvent.press(screen.getByLabelText(r.nextWeek));
    expect(router.setParams).toHaveBeenCalledWith({ week });
  });
});

it('InsightsScreen shows the score, its parts, the week and a text for every chart', async () => {
  jest.mocked(useDayScore).mockReturnValue({
    score: 80,
    parts: {
      protein: { done: 96, of: 120, pct: 80, share: 100 },
      workout: null,
      dsa: null,
      habits: null,
      tasks: null,
    },
  });
  await render(<InsightsScreen />);
  const s = strings.insights;
  expect(screen.getByLabelText(s.scoreLabel(80))).toBeTruthy();
  expect(screen.getByLabelText('Protein: 96 of 120 g, 80%, 100% of the score')).toBeTruthy();
  expect(screen.getByLabelText(/^Problems solved: 2, /)).toBeTruthy();
  expect(screen.getByLabelText(/^Protein, last 30 days: 96 g .*Latest 96 g\.$/)).toBeTruthy();
  expect(screen.getByLabelText(`Focus. ${s.noTrend}`)).toBeTruthy();
});

it('changeText is the difference of the numbers as shown', () => {
  expect(changeText({ key: 'protein', now: 100.4, before: 99.6 })).toBe('Same');
  expect(changeText({ key: 'protein', now: 100.6, before: 99.4 })).toBe('+2 g');
  expect(changeText({ key: 'habits', now: 40, before: 50 }, true)).toBe('down 10 pts');
  expect(changeText({ key: 'solved', now: 3, before: null })).toBeNull();
});
