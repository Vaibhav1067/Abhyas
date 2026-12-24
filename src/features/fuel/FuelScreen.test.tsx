import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { settingDefaults } from '@/domain/settings';
import { strings } from '@/strings';

import { FuelScreen } from './FuelScreen';
import * as repo from './repo';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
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
jest.mock('@/features/settings/repo', () => ({ useSettings: jest.fn() }));
jest.mock('./repo', () => ({
  useDayEntries: jest.fn(),
  useDayWater: () => ({ ml: 1250, loaded: true, fresh: true }),
  useGoalsOn: () => ({
    goalsOn: () => ({ proteinGoalG: 120, waterGoalMl: 3000 }),
    loaded: true,
  }),
  logQuickFood: jest.fn(() => 'e1'),
  addWater: jest.fn(() => 'w1'),
}));

const f = strings.fuel;
const { useSettings } = jest.requireMock('@/features/settings/repo');
const entry = (id: string, mealSlot: string, foodName: string, proteinG: number) =>
  ({ id, mealSlot, foodName, proteinG, foodId: id, quantity: 1, servingLabel: '1 bowl' }) as never;
const withEntries = (...entries: never[]) =>
  jest.mocked(repo.useDayEntries).mockReturnValue({ entries, loaded: true, fresh: true });

beforeEach(() => {
  jest.clearAllMocks();
  useSettings.mockReturnValue({ settings: settingDefaults, loaded: true });
  withEntries();
});

it('an empty day is two containers and one way to add food', async () => {
  await render(<FuelScreen />);
  expect(screen.getByLabelText(/^Protein 0 \/ 120 g/)).toBeTruthy();
  expect(screen.getByLabelText(/^Water 1.3 \/ 3 L/)).toBeTruthy();
  for (const name of Object.values(f.slots)) expect(screen.queryByText(name)).toBeNull();
  await fireEvent.press(screen.getByLabelText(f.addFood));
  expect(router.push).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/fuel/add' }));
  await fireEvent.press(screen.getByLabelText(f.history));
  expect(router.push).toHaveBeenCalledWith('/fuel/history');
});

it('lists only the meals that were eaten, and says a single entry once', async () => {
  withEntries(
    entry('a', 'lunch', 'Dal', 9),
    entry('b', 'lunch', 'Paneer', 18),
    entry('c', 'dinner', 'Curd', 6),
  );
  await render(<FuelScreen />);
  expect(screen.getByText(f.slotTotal(f.slots.lunch, 27))).toBeTruthy();
  expect(screen.getByText(f.slots.dinner)).toBeTruthy();
  expect(screen.queryByText(f.slots.breakfast)).toBeNull();
});

it('one tap adds eggs, whey or water', async () => {
  await render(<FuelScreen />);
  await fireEvent.press(screen.getByLabelText(f.quick.whey));
  expect(repo.logQuickFood).toHaveBeenCalledWith('whey', expect.any(String), expect.any(String));
  await fireEvent.press(screen.getByLabelText(f.waterAdd(500)));
  expect(repo.addWater).toHaveBeenCalledWith(expect.any(String), 500);
});
