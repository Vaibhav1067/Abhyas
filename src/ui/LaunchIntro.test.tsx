import { render, screen } from '@testing-library/react-native';
import { getLinkingURL } from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { useContext } from 'react';
import { Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { LaunchIntro } from './LaunchIntro';
import { StageContext } from './useFocused';

jest.mock('@shopify/react-native-skia', () => ({
  Canvas: () => null,
  Picture: () => null,
  createPicture: () => null,
}));
jest.mock('./drawLaunch', () => ({ launchPaints: jest.fn(), launchReach: () => 17 }));
jest.mock('expo-linking', () => ({ getLinkingURL: jest.fn(() => null) }));
jest.mock('expo-splash-screen', () => ({ setOptions: jest.fn(), hideAsync: jest.fn() }));

const App = () => <Text>{useContext(StageContext) ? 'open' : 'covered'}</Text>;
const start = () =>
  render(
    <LaunchIntro>
      <App />
    </LaunchIntro>,
  );

// the shared mock always has reduce motion on
const reduceMotion = jest.spyOn(Reanimated, 'useReducedMotion');
beforeEach(() => {
  jest.clearAllMocks();
  reduceMotion.mockReturnValue(false);
});

it('covers the app, already there underneath, until the logo has played', async () => {
  await start();
  expect(screen.getByText('covered')).toBeOnTheScreen();
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
});

it('goes straight to the app from a widget or link', async () => {
  jest.mocked(getLinkingURL).mockReturnValueOnce('abhyas://fuel');
  await start();
  expect(screen.getByText('open')).toBeOnTheScreen();
  expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
});

it('goes straight to the app with reduce motion', async () => {
  reduceMotion.mockReturnValue(true);
  await start();
  expect(screen.getByText('open')).toBeOnTheScreen();
  expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
});
