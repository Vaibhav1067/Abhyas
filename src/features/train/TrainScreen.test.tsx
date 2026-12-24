import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { settingDefaults } from '@/domain/settings';
import { strings } from '@/strings';
import { dayKey } from '@/utils/dates';

import * as repo from './repo';
import { TrainScreen } from './TrainScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
// always open, so its rows can be pressed
jest.mock('@/ui/Sheet', () => ({
  Sheet: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/ui/Poster', () => ({ Poster: () => null }));
jest.mock('./components/MuscleTile', () => ({ MuscleTile: () => null }));
jest.mock('@/features/settings/repo', () => ({
  useSettings: () => ({
    settings: jest.requireActual('@/domain/settings').settingDefaults,
    loaded: true,
  }),
}));
jest.mock('./repo', () => ({
  useActivePlan: jest.fn(),
  useActiveWorkout: jest.fn(() => ({ workout: null })),
  useWorkoutsBetween: () => ({ list: [] }),
  useDoneSets: () => [],
  useBodyWeights: () => ({ list: [{ weightKg: 72.5 }] }),
  ensureDayTemplates: jest.fn(),
  syncRotation: jest.fn(),
  advanceRotation: jest.fn(),
  setTrainPlan: jest.fn(),
  startWorkout: jest.fn(() => 'w'),
}));

const t = strings.train;
const day = (id: string, name: string, sortOrder: number) => ({
  id,
  name,
  kind: 'train',
  weekday: null,
  sortOrder,
  items: [],
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(repo.useActivePlan).mockReturnValue({
    program: { name: 'Push pull', mode: 'rotation', startedDay: null, deloadEveryWeeks: null },
    days: [day('push', 'Push', 0), day('pull', 'Pull', 1)],
    rotationIndex: 0,
    loaded: true,
  } as unknown as ReturnType<typeof repo.useActivePlan>);
});

it("changes today's plan from one sheet", async () => {
  await render(<TrainScreen />);
  expect(settingDefaults.trainPlan.overrides).toEqual({});
  for (const row of [t.moveTomorrow, t.rest, t.skip]) {
    await fireEvent.press(screen.getByLabelText(row));
    const saved = jest.mocked(repo.setTrainPlan).mock.lastCall?.[0];
    expect(Object.keys(saved?.overrides ?? {})).toContain(dayKey());
  }
  expect(repo.advanceRotation).toHaveBeenCalledTimes(1);
  // the same sheet goes on to ask which day
  await fireEvent.press(screen.getByLabelText(t.swap));
  await fireEvent.press(screen.getByLabelText(/^Pull, /));
  expect(repo.setTrainPlan).toHaveBeenCalledTimes(4);
});

it('starts another workout without touching the plan', async () => {
  await render(<TrainScreen />);
  await fireEvent.press(screen.getByLabelText(t.different));
  await fireEvent.press(screen.getByLabelText(t.emptyWorkout));
  expect(repo.startWorkout).toHaveBeenCalledWith(null, expect.anything());
  expect(repo.setTrainPlan).not.toHaveBeenCalled();
});

it('has nothing to change while a workout runs; the rest is a list', async () => {
  jest
    .mocked(repo.useActiveWorkout)
    .mockReturnValue({ workout: { id: 'w' } } as unknown as ReturnType<
      typeof repo.useActiveWorkout
    >);
  await render(<TrainScreen />);
  expect(screen.queryByLabelText(t.changeToday)).toBeNull();
  for (const [label, path] of [
    [`${t.mySplit}, Push pull`, '/train/split'],
    [t.history, '/train/history'],
    [`${t.body}, 72.5 kg`, '/train/body'],
    [t.cardio, '/train/cardio'],
    [t.library, '/train/library'],
  ]) {
    await fireEvent.press(screen.getByLabelText(label));
    expect(router.push).toHaveBeenLastCalledWith(path);
  }
});
