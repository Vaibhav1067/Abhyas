import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { type ComponentProps, useEffect, useState } from 'react';

import { strings } from '@/strings';
import { ThemeProvider } from '@/theme/ThemeProvider';

import type { Ruler } from '@/ui/Ruler';

import type { SetRow, WorkoutExerciseView } from '../repo';
import { FocusView, logged, nextText } from './FocusView';

jest.mock('@/services/haptics', () => ({
  haptics: { tap: jest.fn(), charge: jest.fn(() => jest.fn()), record: jest.fn() },
}));
// the real one needs the gesture runtime; this one drags and lets go when told to
let mockRulers: Record<string, RulerProps> = {};
jest.mock('@/ui/Ruler', () => ({
  Ruler: (props: RulerProps) => {
    mockRulers[props.accessibilityLabel ?? ''] = props;
    return null;
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

type RulerProps = ComponentProps<typeof Ruler>;
const w = strings.workout;
const PLATES = [20, 10, 5, 2.5, 1.25].map((kg) => ({ kg, count: 2 }));

const set = (id: string, over: Partial<SetRow> = {}) =>
  ({
    id,
    workoutExerciseId: id.slice(0, -1),
    setType: 'normal',
    weightKg: 60,
    perSide: false,
    addedOrAssistKg: null,
    reps: 8,
    durationSec: null,
    completed: false,
    isPrWeight: false,
    isPrE1rm: false,
    isPrReps: false,
    ...over,
  }) as SetRow;

const ex = (id: string, name: string, sets: SetRow[], over: object = {}) =>
  ({
    id,
    exerciseId: `lib-${id}`,
    note: null,
    supersetGroup: null,
    exercise: { name, type: 'weight_reps' },
    sets,
    repMin: 6,
    repMax: 8,
    restSec: 90,
    ...over,
  }) as unknown as WorkoutExerciseView;

const bench = (sets = [set('a1'), set('a2')], over = {}) => ex('a', 'Bench press', sets, over);
const row = (sets = [set('b1'), set('b2')], over = {}) => ex('b', 'Barbell row', sets, over);

const spies = {
  onEdit: jest.fn(),
  onChange: jest.fn(),
  onAddSet: jest.fn(),
  onFinish: jest.fn(),
  onConfirm: jest.fn(),
};
let failing = false;
let setList: (list: WorkoutExerciseView[]) => void;

/** Stands in for the screen and its live query: a tick comes back as new rows. */
function Host({ start, pr }: { start: WorkoutExerciseView[]; pr?: string }) {
  const [list, set_] = useState(start);
  const [view, setView] = useState<string | undefined>(undefined);
  useEffect(() => {
    setList = set_;
  }, []);
  return (
    <ThemeProvider>
      <FocusView
        exercises={list}
        viewId={view}
        onView={setView}
        previous={new Map([['lib-a', [set('p1', { weightKg: 57.5, completed: true })]]])}
        onTick={(s) => {
          set_((l) =>
            l.map((e) => ({
              ...e,
              sets: e.sets.map((x) =>
                x.id === s.id ? { ...x, completed: !x.completed, isPrWeight: x.id === pr } : x,
              ),
            })),
          );
          return true;
        }}
        onEdit={spies.onEdit}
        plates={PLATES}
        onChange={(s, numbers) => {
          spies.onChange(s.id, numbers);
          if (failing) return false;
          set_((l) =>
            l.map((e) => ({
              ...e,
              sets: e.sets.map((x) => (x.id === s.id ? { ...x, ...numbers } : x)),
            })),
          );
          return true;
        }}
        onAddSet={spies.onAddSet}
        timer={null}
        onFinish={spies.onFinish}
        onConfirmFinish={spies.onConfirm}
      />
    </ThemeProvider>
  );
}

const show = (start: WorkoutExerciseView[], pr?: string) => render(<Host start={start} pr={pr} />);
const title = () => screen.getByRole('header').props.children;
const log = async () => {
  await fireEvent.press(screen.getByLabelText(w.logSet));
  await act(async () => jest.advanceTimersByTime(1000));
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockRulers = {};
  failing = false;
});
afterEach(() => jest.useRealTimers());

describe('FocusView', () => {
  it('shows the next open set with its numbers and last time', async () => {
    await show([bench([set('a1', { completed: true }), set('a2')]), row()]);
    expect(title()).toBe('Bench press');
    expect(screen.getByText(w.setOf(2, 2))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Edit Set 2 of 2, 60 kg, 8 reps'));
    expect(spies.onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'a2' }));
  });

  it('shows last time for the same set, and says when there was none', async () => {
    await show([bench(), row()]);
    expect(screen.getByText(w.lastTime('57.5 × 8'))).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText(w.nextExercise)[0]);
    expect(screen.getByText(w.firstTime)).toBeTruthy();
  });

  it('logs through a superset: A1, B1, A2, B2, then offers Finish', async () => {
    await show([
      bench(undefined, { supersetGroup: 1 }),
      row([set('b1'), set('b2')], { supersetGroup: 1 }),
    ]);
    const seen = [];
    for (let i = 0; i < 4; i++) {
      seen.push(title());
      await log();
    }
    expect(seen).toEqual(['Bench press', 'Barbell row', 'Bench press', 'Barbell row']);
    expect(screen.getByText(w.allLogged)).toBeTruthy();
    expect(screen.queryByLabelText(w.logSet)).toBeNull();
    const finish = screen.getByLabelText(w.holdFinish);
    await fireEvent(finish, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    expect(spies.onConfirm).toHaveBeenCalledTimes(1);
    expect(spies.onFinish).not.toHaveBeenCalled();
  });

  it('ignores a double tap that would log the next exercise', async () => {
    await show([bench([set('a1')]), row()]);
    await fireEvent.press(screen.getByLabelText(w.logSet));
    await fireEvent.press(screen.getByLabelText(w.logSet));
    expect(title()).toBe('Barbell row');
    expect(screen.getByText(w.setOf(1, 2))).toBeTruthy();
  });

  it('keeps the just-logged set in reach: a new best sticks, undo goes back to it', async () => {
    await show([bench([set('a1')]), row()], 'a1');
    await log();
    expect(title()).toBe('Barbell row');
    expect(screen.getByLabelText(strings.stickers.newBest)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(w.untick('Bench press, 60 × 8')));
    expect(title()).toBe('Bench press');
    expect(screen.getByLabelText(w.logSet)).toBeTruthy();
  });

  it('stays where you browse, also when the data changes', async () => {
    await show([bench(), row()]);
    await fireEvent.press(screen.getAllByLabelText(w.nextExercise)[0]);
    await act(async () => setList([bench([set('a1', { reps: 10 }), set('a2')]), row()]));
    expect(title()).toBe('Barbell row');
  });

  it('a finished exercise says so and leads on to the next open one', async () => {
    await show([bench(), row([set('b1', { completed: true })]), ex('c', 'Curl', [set('c1')])]);
    await fireEvent.press(screen.getAllByLabelText(w.nextExercise)[0]);
    expect(screen.getByText(w.exerciseDone)).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText(w.nextExercise)[0]);
    expect(title()).toBe('Curl');
  });

  it('moves on when the exercise on show is removed', async () => {
    await show([bench(), row()]);
    await fireEvent.press(screen.getAllByLabelText(w.nextExercise)[0]);
    await act(async () => setList([bench()]));
    expect(title()).toBe('Bench press');
  });

  it('an exercise without sets offers one, and is not called done', async () => {
    await show([bench([])]);
    expect(screen.queryByText(w.allLogged)).toBeNull();
    expect(screen.queryByText(w.exerciseDone)).toBeNull();
    await fireEvent.press(screen.getByLabelText(w.addSet));
    expect(spies.onAddSet).toHaveBeenCalledWith('a');
  });

  it('offers finishing early only once a set is logged, and asks first', async () => {
    await show([bench(), row()]);
    expect(screen.queryByLabelText(w.finishEarly)).toBeNull();
    await log();
    expect(screen.queryByLabelText(w.holdFinish)).toBeNull();
    await fireEvent.press(screen.getByLabelText(w.finishEarly));
    expect(spies.onConfirm).toHaveBeenCalledTimes(1);
    expect(spies.onFinish).not.toHaveBeenCalled();
  });
});

describe('the rulers', () => {
  const barbell = { exercise: { name: 'Bench press', type: 'weight_reps', equipment: 'barbell' } };
  const numbers = () => screen.getByLabelText(/^Edit /).props.accessibilityLabel;

  it('shows the number and loads the bar while dragging, and saves on letting go', async () => {
    await show([bench(undefined, barbell)]);
    expect(screen.getByLabelText(`${w.plates} 20`)).toBeTruthy();
    await act(async () => mockRulers[w.weight].onPreview(65));
    expect(screen.getByLabelText(`${w.plates} 20, 2.5`)).toBeTruthy();
    expect(spies.onChange).not.toHaveBeenCalled();
    await act(async () => mockRulers[w.weight].onChange(65));
    expect(spies.onChange).toHaveBeenCalledWith('a1', { weightKg: 65 });
    expect(numbers()).toBe('Edit Set 1 of 2, 65 kg, 8 reps');
  });

  it('changes the reps on their own', async () => {
    await show([bench()]);
    await act(async () => mockRulers[w.reps].onChange(6));
    expect(spies.onChange).toHaveBeenCalledWith('a1', { reps: 6 });
  });

  it('writes nothing when let go where it started', async () => {
    await show([bench()]);
    await act(async () => mockRulers[w.weight].onChange(60));
    expect(spies.onChange).not.toHaveBeenCalled();
  });

  it('goes back to the saved number when it could not be saved', async () => {
    failing = true;
    await show([bench(undefined, barbell)]);
    await act(async () => mockRulers[w.weight].onPreview(65));
    await act(async () => mockRulers[w.weight].onChange(65));
    expect(screen.getByLabelText(`${w.plates} 20`)).toBeTruthy();
  });

  it('starts a barbell with no weight yet at the empty bar', async () => {
    await show([bench([set('a1', { weightKg: null })], barbell)]);
    expect(mockRulers[w.weight].value).toBe(20);
    expect(screen.getByLabelText(w.platesBar)).toBeTruthy();
    expect(numbers()).toBe('Edit Set 1 of 1, 8 reps');
    await act(async () => mockRulers[w.weight].onChange(20));
    expect(spies.onChange).toHaveBeenCalledWith('a1', { weightKg: 20 });
  });

  it('stores no added weight as none', async () => {
    const pull = { exercise: { name: 'Pull-up', type: 'bodyweight_reps' } };
    await show([bench([set('a1', { weightKg: null, addedOrAssistKg: 5 })], pull)]);
    await act(async () => mockRulers[w.added].onChange(0));
    expect(spies.onChange).toHaveBeenCalledWith('a1', { addedOrAssistKg: null });
  });
});

describe('nextText', () => {
  it('names the exercise, the set and its numbers', () => {
    expect(nextText([bench([set('a1', { completed: true }), set('a2')])])).toBe(
      'Next: Bench press · set 2 · 60 × 8',
    );
  });
  it('counts warm-ups apart and leaves out numbers that are not set', () => {
    const warm = set('a1', { setType: 'warmup', weightKg: 20, reps: 10 });
    expect(nextText([bench([warm, set('a2')])])).toBe('Next: Bench press · warm-up · 20 × 10');
    expect(
      nextText([bench([{ ...warm, completed: true }, set('a2', { weightKg: null, reps: null })])]),
    ).toBe('Next: Bench press · set 1');
  });
  it('is null when nothing is left', () => {
    expect(nextText([bench([set('a1', { completed: true })])])).toBeNull();
    expect(nextText([])).toBeNull();
  });
});

it('logged tells nothing, some and all apart', () => {
  const done = set('a1', { completed: true });
  expect(logged([])).toBe('nothing');
  expect(logged([bench()])).toBe('nothing');
  expect(logged([bench([done, set('a2')])])).toBe('some');
  expect(logged([bench([done]), row([])])).toBe('all');
});
