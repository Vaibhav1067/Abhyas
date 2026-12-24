import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';

import { strings } from '@/strings';
import { ThemeProvider } from '@/theme/ThemeProvider';

import type { WorkoutExerciseView } from '../repo';
import * as repo from '../repo';
import { ExerciseSheet, type ExerciseSheetRef } from './ExerciseSheet';

jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetTextInput: jest.requireActual('react-native').TextInput,
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
const mockDismiss = jest.fn();
jest.mock('@/ui/Sheet', () => {
  const { useImperativeHandle } = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return {
    Sheet: ({ ref, title, children }: { ref: unknown; title: string; children: unknown }) => {
      useImperativeHandle(ref, () => ({ present: jest.fn(), dismiss: mockDismiss }));
      return (
        <>
          <Text>{title}</Text>
          {children}
        </>
      );
    },
  };
});
jest.mock('../repo', () => ({ quickLog: jest.fn(() => true), setExerciseNote: jest.fn() }));

const w = strings.workout;
const ex = (id: string, name: string, type = 'weight_reps') =>
  ({ id, note: null, exercise: { name, type }, sets: [] }) as unknown as WorkoutExerciseView;
const list = [ex('a', 'Bench press'), ex('b', 'Plank', 'duration')];

async function open(id: string, page?: 'note') {
  const ref = createRef<ExerciseSheetRef>();
  const onAction = jest.fn();
  const sheet = (exercises: WorkoutExerciseView[]) => (
    <ThemeProvider>
      <ExerciseSheet ref={ref} exercises={exercises} warmUpId="a" onAction={onAction} />
    </ThemeProvider>
  );
  const view = await render(sheet(list));
  await act(async () => ref.current?.present(id, page));
  return { onAction, show: (exercises: WorkoutExerciseView[]) => view.rerender(sheet(exercises)) };
}

beforeEach(() => jest.clearAllMocks());

it('moves an exercise step by step without closing, and stops at the ends', async () => {
  const { onAction, show } = await open('a');
  expect(screen.getByText(w.exerciseOf(1, 2))).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(`${w.moveUp}, Bench press`));
  expect(onAction).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText(`${w.moveDown}, Bench press`));
  expect(onAction).toHaveBeenCalledWith(list[0], 'down');
  expect(mockDismiss).not.toHaveBeenCalled();
  await show([list[1], list[0]]);
  expect(screen.getByText(w.exerciseOf(2, 2))).toBeTruthy();
});

it('offers what fits the exercise, and closes for it', async () => {
  const { onAction } = await open('b');
  expect(screen.queryByLabelText(w.quick)).toBeNull();
  expect(screen.queryByLabelText(w.warmups)).toBeNull();
  await fireEvent.press(screen.getByLabelText(w.replace));
  expect(onAction).toHaveBeenCalledWith(list[1], 'replace');
  expect(mockDismiss).toHaveBeenCalledTimes(1);
});

it('turns into quick log, and opens on the note when that was tapped', async () => {
  const { onAction } = await open('a');
  expect(screen.getByLabelText(w.warmups)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(w.quick));
  await fireEvent.changeText(screen.getByLabelText(strings.quickLog.label), '3 × 8 @ 50');
  await fireEvent.press(screen.getByLabelText(strings.quickLog.log));
  expect(repo.quickLog).toHaveBeenCalledWith('a', expect.anything());
  expect(onAction).not.toHaveBeenCalled();
});

it('saves the note as it is typed', async () => {
  await open('a', 'note');
  await fireEvent.changeText(screen.getByLabelText('Bench press'), 'seat 4');
  expect(repo.setExerciseNote).toHaveBeenCalledWith('a', 'seat 4');
});
