import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { strings } from '@/strings';
import { addDays, dayKey } from '@/utils/dates';

import { TasksToday } from './components/TasksToday';
import * as repo from './repo';
import { TaskScreen } from './TaskScreen';
import { TasksScreen } from './TasksScreen';

// router is faked, so no ThemeProvider (it needs the real one): the theme defaults to Paper
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));
// needs the native worklets runtime; the rows inside it are what is tested
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// native; reached through the form's ToggleLine
jest.mock('@/services/notifications', () => ({}));
jest.mock('@/utils/ids', () => ({ newId: () => 'new-step' }));
jest.mock('./repo', () => ({
  useTasks: jest.fn(),
  useTask: jest.fn(),
  useCategories: jest.fn(),
  saveTask: jest.fn(() => 'id'),
  setTaskDone: jest.fn(),
  setTasksDeleted: jest.fn(),
  setSubtaskDone: jest.fn(),
}));

const mocked = jest.mocked(repo);
const s = strings.tasks;
const today = dayKey();
const category = (id: string, name: string): repo.CategoryRow => ({
  id,
  name,
  tone: 'dsa',
  sortOrder: 0,
  archived: false,
  createdAt: 0,
  updatedAt: 0,
});
const EXAM = category('seed-category-exam', 'Exam');
const task = (id: string, p: Partial<repo.TaskRow> = {}): repo.TaskRow => ({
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

function setup(tasks: repo.TaskRow[]) {
  mocked.useTasks.mockReturnValue({ tasks, loaded: true });
  mocked.useTask.mockImplementation((id) => ({
    task: tasks.find((t) => t.id === id),
    loaded: true,
  }));
  mocked.useCategories.mockReturnValue({ categories: [EXAM], loaded: true });
}

beforeEach(() => jest.clearAllMocks());

describe('TasksToday', () => {
  it('counts down the exam and the next deadline, and ticks what is due', async () => {
    setup([
      task('OS paper', { categoryId: EXAM.id, category: EXAM, dueDay: addDays(today, 5) }),
      task('Hackathon form', { isDeadline: true, dueDay: addDays(today, 3) }),
      task('Late form', { isDeadline: true, dueDay: addDays(today, -2) }),
      task('Buy milk', { dueDay: today }),
    ]);
    await render(<TasksToday />);
    expect(screen.getByLabelText(/^Exam: OS paper, 5 days left/)).toBeTruthy();
    expect(screen.getByLabelText(/^Deadline: Hackathon form, 3 days left/)).toBeTruthy();
    expect(screen.queryByLabelText(/^Deadline: Late form/)).toBeNull();
    expect(screen.getByText(/2 days late/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(s.tick('Buy milk')));
    expect(repo.setTaskDone).toHaveBeenCalledWith('Buy milk', true);
  });

  it('is empty with a way to add', async () => {
    setup([]);
    await render(<TasksToday />);
    await fireEvent.press(screen.getByLabelText(s.empty.today));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/plan/task', params: { day: today } });
  });
});

describe('TasksScreen', () => {
  it('switches views and undoes a tick', async () => {
    setup([task('Someday'), task('Old', { completedAt: 5 })]);
    await render(<TasksScreen />);
    expect(screen.getByLabelText(s.empty.today)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(s.views.upcoming));
    expect(screen.getByText(s.noDate)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(s.tick('Someday')));
    await fireEvent.press(screen.getByLabelText(strings.fuel.undo));
    expect(jest.mocked(repo.setTaskDone).mock.calls).toEqual([
      ['Someday', true],
      ['Someday', false, undefined],
    ]);
    await fireEvent.press(screen.getByLabelText(s.views.done));
    expect(screen.getByText('Old')).toBeTruthy();
  });
});

describe('TaskScreen', () => {
  it('saves a new task, with a step typed but not added', async () => {
    setup([]);
    await render(<TaskScreen />);
    await fireEvent.changeText(screen.getByLabelText(s.name), 'DBMS');
    await fireEvent.press(screen.getByLabelText('Exam'));
    expect(screen.getByText(s.examHint)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(s.tomorrow));
    await fireEvent.changeText(screen.getByLabelText(s.newStep), 'revise');
    await fireEvent.press(screen.getAllByLabelText(s.save)[0]);
    expect(repo.saveTask).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'DBMS',
        categoryId: EXAM.id,
        dueDay: addDays(today, 1),
        subtasks: [{ id: 'new-step', title: 'revise', done: false }],
      }),
      undefined,
    );
    expect(router.back).toHaveBeenCalled();
  });

  it('will not save a deadline without a day', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'a' });
    setup([task('a', { isDeadline: true })]);
    await render(<TaskScreen />);
    expect(screen.getByText(s.problems.deadline)).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText(s.save)[0]);
    expect(repo.saveTask).not.toHaveBeenCalled();
  });
});
