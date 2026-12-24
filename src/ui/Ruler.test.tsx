import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { haptics } from '@/services/haptics';

import { Ruler } from './Ruler';

jest.mock('@/services/haptics', () => ({ haptics: { selection: jest.fn() } }));
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...a: unknown[]) => void, ...a: unknown[]) => fn(...a),
}));
// the shared Reanimated stand-in has no reactions; the drag itself is checked on a phone
Object.assign(jest.requireMock('react-native-reanimated'), { useAnimatedReaction: () => {} });

type Handler = (e: object) => void;
const mockPan: Record<string, Handler> = {};
jest.mock('react-native-gesture-handler', () => {
  const pan: object = new Proxy(
    {},
    {
      get: (_t, name: string) => (arg: Handler) => {
        mockPan[name] = arg;
        return pan;
      },
    },
  );
  return {
    Gesture: { Pan: () => pan },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  };
});

const onChange = jest.fn(() => true);
const onPreview = jest.fn();
const show = (value: number, label?: string) =>
  render(
    <Ruler
      value={value}
      step={2.5}
      min={0}
      max={1000}
      onPreview={onPreview}
      onChange={onChange}
      accessibilityLabel={label}
      spoken={`${value} kg`}
    />,
  );
const drag = (dx: number, velocityX = 0) =>
  act(async () => {
    mockPan.onStart({});
    mockPan.onUpdate({ translationX: dx });
    mockPan.onFinalize({ velocityX });
  });
const step = (actionName: string) =>
  fireEvent(screen.getByLabelText('Weight'), 'accessibilityAction', {
    nativeEvent: { actionName },
  });

beforeEach(() => jest.clearAllMocks());

it('dragging left raises the value, and it is saved the moment you let go', async () => {
  await show(60);
  await drag(-24);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith(65);
  expect(onPreview).toHaveBeenLastCalledWith(65);
});

it('a flick carries on, but not past the end', async () => {
  await show(5);
  await drag(20, 3000);
  expect(onChange).toHaveBeenCalledWith(0);
});

it('goes back when the value could not be saved', async () => {
  onChange.mockReturnValueOnce(false);
  await show(60);
  await drag(-24);
  // from the saved 60 again, not from the lost 65
  await drag(-12);
  expect(onChange).toHaveBeenLastCalledWith(62.5);
});

it('a touch that never became a drag changes nothing', async () => {
  await show(60);
  await act(async () => mockPan.onFinalize({ velocityX: 0 }));
  expect(onChange).not.toHaveBeenCalled();
});

it('a screen reader steps through it, from an odd weight to the next mark', async () => {
  await show(61.25, 'Weight');
  await step('increment');
  expect(onChange).toHaveBeenLastCalledWith(62.5);
  await step('decrement');
  expect(onChange).toHaveBeenLastCalledWith(60);
  expect(haptics.selection).toHaveBeenCalledTimes(2);
});

it('stops at the end for a screen reader too', async () => {
  await show(0, 'Weight');
  await step('decrement');
  expect(onChange).not.toHaveBeenCalled();
});
