import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { HoldButton } from './HoldButton';

const mockQuiet = jest.fn();
jest.mock('@/services/haptics', () => ({
  haptics: { charge: () => mockQuiet, thud: jest.fn() },
}));

const onHold = jest.fn();
const onAccessiblePress = jest.fn();
const button = () => screen.getByRole('button', { name: 'Finish' });

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  await render(
    <HoldButton
      label="Finish"
      holdingLabel="Keep holding"
      onHold={onHold}
      onAccessiblePress={onAccessiblePress}
      holdMs={900}
    />,
  );
});
afterEach(() => jest.useRealTimers());

it('does nothing when let go early', async () => {
  await fireEvent(button(), 'pressIn');
  await act(async () => jest.advanceTimersByTime(600));
  await fireEvent(button(), 'pressOut');
  expect(mockQuiet).toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(2000));
  expect(onHold).not.toHaveBeenCalled();
});

it('fires once when held to the end', async () => {
  await fireEvent(button(), 'pressIn');
  await act(async () => jest.advanceTimersByTime(900));
  await fireEvent(button(), 'pressOut');
  await act(async () => jest.advanceTimersByTime(2000));
  expect(onHold).toHaveBeenCalledTimes(1);
});

it('gives screen readers a way that needs no holding', async () => {
  await fireEvent(button(), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  expect(onAccessiblePress).toHaveBeenCalledTimes(1);
  expect(onHold).not.toHaveBeenCalled();
});
