import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Trash } from 'phosphor-react-native';
import type { Ref } from 'react';
import type {
  SwipeableMethods,
  SwipeableProps,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import * as Reanimated from 'react-native-reanimated';

import { haptics } from '@/services/haptics';

import { Row } from './HairlineList';
import { Text } from './Text';

jest.mock('@/services/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: () => void) => fn() }));
// the shared Reanimated stand-in has no reactions: run each once per render
Object.assign(jest.requireMock('react-native-reanimated'), {
  useAnimatedReaction: (prepare: () => unknown, react: (now: unknown, was: null) => void) =>
    react(prepare(), null),
});
jest.mock('@shopify/react-native-skia', () => {
  const { View } = jest.requireActual('react-native');
  const path: object = new Proxy({}, { get: () => () => path });
  return {
    Canvas: () => <View testID="canvas" />,
    Skia: { PathBuilder: { Make: () => path }, XYWHRect: () => null },
  };
});

// the real one needs the native runtime; these tests play its part through the callbacks it was given
let mockSwipeable: SwipeableProps | undefined;
let mockSlid = 0;
const mockClose = jest.fn();
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  SwipeDirection: { LEFT: 'left', RIGHT: 'right' },
  default: function Swipeable(props: SwipeableProps & { ref?: Ref<Partial<SwipeableMethods>> }) {
    mockSwipeable = props;
    jest
      .requireActual<typeof import('react')>('react')
      .useImperativeHandle(props.ref as Ref<Partial<SwipeableMethods>>, () => ({
        close: mockClose,
      }));
    const value = { get: () => mockSlid } as Reanimated.SharedValue<number>;
    return (
      <>
        {props.renderLeftActions?.(value, value, {} as SwipeableMethods)}
        {props.renderRightActions?.(value, value, {} as SwipeableMethods)}
        {props.children}
      </>
    );
  },
}));

type Event =
  'onSwipeableOpenStartDrag' | 'onSwipeableWillOpen' | 'onSwipeableOpen' | 'onSwipeableClose';
const fire = (event: Event, direction: 'left' | 'right') =>
  act(async () => {
    mockSwipeable?.[event]?.(direction as never);
  });
const canvases = () => screen.queryAllByTestId('canvas', { includeHiddenElements: true });

const onComplete = jest.fn();
const complete = { label: 'Finish', onComplete };
const onDelete = jest.fn();
const actions = [{ icon: Trash, label: 'Delete', onPress: onDelete }];

beforeEach(() => {
  jest.clearAllMocks();
  mockSwipeable = undefined;
  mockSlid = 0;
  jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(false);
});

it('leaves a row without `complete` as it was', async () => {
  const { rerender } = await render(<Row title="Eggs" />);
  expect(mockSwipeable).toBeUndefined();
  await rerender(<Row title="Eggs" actions={actions} />);
  expect(Object.keys(mockSwipeable ?? {}).sort()).toEqual(
    [
      'children',
      'friction',
      'overshootRight',
      'ref',
      'renderRightActions',
      'rightThreshold',
    ].sort(),
  );
});

it('holds a canvas only while it is swiped', async () => {
  await render(<Row title="DBMS" complete={complete} actions={actions} />);
  expect(canvases()).toHaveLength(0);
  mockSlid = 40;
  await fire('onSwipeableOpenStartDrag', 'right');
  expect(canvases()).toHaveLength(1);
  expect(haptics.tap).not.toHaveBeenCalled();
  await fire('onSwipeableClose', 'left');
  expect(canvases()).toHaveLength(0);
  expect(onComplete).not.toHaveBeenCalled();
});

it('marks the point of no return with a light haptic', async () => {
  await render(<Row title="DBMS" complete={complete} />);
  mockSlid = 80;
  await fire('onSwipeableOpenStartDrag', 'right');
  expect(haptics.tap).toHaveBeenCalled();
});

it('completes once per swipe, then slides shut', async () => {
  await render(<Row title="DBMS" complete={complete} />);
  await fire('onSwipeableOpenStartDrag', 'right');
  await fire('onSwipeableWillOpen', 'right');
  expect(onComplete).toHaveBeenCalledTimes(1);
  // grabbed again while it settles
  await fire('onSwipeableWillOpen', 'right');
  await fire('onSwipeableOpen', 'right');
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(mockClose).toHaveBeenCalledTimes(1);
  await fire('onSwipeableClose', 'left');
  await fire('onSwipeableOpenStartDrag', 'right');
  await fire('onSwipeableWillOpen', 'right');
  expect(onComplete).toHaveBeenCalledTimes(2);
});

it('completes once when that takes the row off the list', async () => {
  const { rerender } = await render(<Row title="DBMS" complete={complete} />);
  onComplete.mockImplementationOnce(() => void rerender(<Text>gone</Text>));
  await fire('onSwipeableOpenStartDrag', 'right');
  await fire('onSwipeableWillOpen', 'right');
  await fire('onSwipeableOpen', 'right');
  expect(onComplete).toHaveBeenCalledTimes(1);
});

it('slides shut when finishing it took `complete` away', async () => {
  const box = <Text>box</Text>;
  const { rerender } = await render(<Row title="DBMS" before={box} complete={complete} />);
  await fire('onSwipeableOpenStartDrag', 'right');
  await fire('onSwipeableWillOpen', 'right');
  await rerender(<Row title="DBMS" before={box} />);
  // the button stays until the row has covered it
  expect(canvases()).toHaveLength(1);
  await fire('onSwipeableOpen', 'right');
  expect(mockClose).toHaveBeenCalledTimes(1);
  await fire('onSwipeableClose', 'left');
  expect(canvases()).toHaveLength(0);
  expect(mockSwipeable?.enabled).toBe(false);
});

it('swiping left shows the actions and completes nothing', async () => {
  await render(<Row title="DBMS" complete={complete} actions={actions} />);
  await fire('onSwipeableOpenStartDrag', 'left');
  await fire('onSwipeableWillOpen', 'left');
  await fire('onSwipeableOpen', 'left');
  expect(mockClose).not.toHaveBeenCalled();
  expect(onComplete).not.toHaveBeenCalled();
  expect(canvases()).toHaveLength(0);
  await fireEvent.press(screen.getByLabelText('Delete'));
  expect(onDelete).toHaveBeenCalledTimes(1);
});

it('has no liquid under reduce motion', async () => {
  jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
  await render(<Row title="DBMS" complete={complete} />);
  mockSlid = 80;
  await fire('onSwipeableOpenStartDrag', 'right');
  expect(haptics.tap).toHaveBeenCalled();
  expect(canvases()).toHaveLength(0);
});

it('offers both to screen readers', async () => {
  await render(<Row title="DBMS" complete={complete} actions={actions} />);
  const row = screen.getByLabelText('DBMS');
  expect(row.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual([
    'Finish',
    'Delete',
  ]);
  await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'Finish' } });
  expect(onComplete).toHaveBeenCalledTimes(1);
});
