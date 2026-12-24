import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { strings } from '@/strings';
import { addDays, dayKey } from '@/utils/dates';

import { CodeScreen } from './CodeScreen';
import * as repo from './repo';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/ui/PaperMountain', () => ({ PaperMountain: () => null }));
jest.mock('@/ui/LineChart', () => ({ LineChart: () => null }));
const mockPresent = jest.fn();
jest.mock('@/ui/Sheet', () => {
  const { useImperativeHandle } = jest.requireActual('react');
  return {
    Sheet: ({ ref, children }: { ref: unknown; children: React.ReactNode }) => {
      useImperativeHandle(ref, () => ({ present: mockPresent }));
      return children;
    },
  };
});
jest.mock('@/features/settings/repo', () => ({
  useSettings: () => ({
    settings: jest.requireActual('@/domain/settings').settingDefaults,
    loaded: true,
  }),
  setSetting: jest.fn(),
}));
jest.mock('./repo', () => ({
  useLogs: jest.fn(() => ({ logs: [], loaded: true })),
  useDsaPlan: jest.fn(),
  useRevisits: jest.fn(() => ({ items: [] })),
  useTags: () => ({ tags: [] }),
  useSheet: () => ({ items: [] }),
}));

const t = strings.code;
const plan = (target: number, targetDay: string) =>
  jest.mocked(repo.useDsaPlan).mockReturnValue({
    target,
    targetDay,
    startDay: dayKey(),
    loaded: true,
  } as unknown as ReturnType<typeof repo.useDsaPlan>);

beforeEach(() => jest.clearAllMocks());

it('says the pace in one line and lists the rest', async () => {
  plan(20, addDays(dayKey(), 9));
  await render(<CodeScreen />);
  expect(screen.getByText('On track · 0 of 2 today · 10 days left')).toBeTruthy();
  for (const [label, path] of [
    [t.log, '/code/log'],
    [t.revisit, '/code/revisit'],
    [t.topics, '/code/topics'],
    [`${t.sheet}, ${strings.sheet.progress(0, 0)}`, '/code/sheet'],
    [t.prep, '/code/prep'],
    [t.all, '/code/logs'],
  ]) {
    await fireEvent.press(screen.getByLabelText(label));
    expect(router.push).toHaveBeenLastCalledWith(path);
  }
  await fireEvent.press(screen.getByLabelText(t.progress));
  expect(mockPresent).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText(`${t.pace}, 2.0`)).toBeTruthy();
});

it('asks for one a day once the date has passed', async () => {
  plan(20, addDays(dayKey(), -1));
  await render(<CodeScreen />);
  expect(screen.getByText(`${t.status.overdue} · 0 of 1 today`)).toBeTruthy();
});
