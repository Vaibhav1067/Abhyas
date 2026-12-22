import { act, renderHook } from '@testing-library/react-native';
import { AppState, Platform } from 'react-native';
import { requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget';

import { db as appDb } from '@/db/client';
import * as schema from '@/db/schema';
import { setSetting } from '@/features/settings/ops';
import { palettes } from '@/theme/tokens';

import { draw } from './draw';
import { widgetPalettes } from './look';
import { refreshWidgets, useWidgetRefresh } from './refresh';
import { widgetTask } from './task';
import { WIDGET_NAMES } from './types';

let mockChanged: (e: { tableName: string }) => void = () => {};
jest.mock('expo-sqlite', () => ({
  addDatabaseChangeListener: (l: typeof mockChanged) => {
    mockChanged = l;
    return { remove: () => (mockChanged = () => {}) };
  },
}));
let mockDbFails = false;
jest.mock('@/db/client', () => {
  const Database = jest.requireActual('better-sqlite3');
  const { drizzle } = jest.requireActual('drizzle-orm/better-sqlite3');
  const { migrate } = jest.requireActual('drizzle-orm/better-sqlite3/migrator');
  const db = drizzle(new Database(':memory:'));
  migrate(db, { migrationsFolder: 'src/db/migrations' });
  return {
    get db() {
      if (mockDbFails) throw new Error('cannot open');
      return db;
    },
  };
});
jest.mock('./draw', () => ({ draw: jest.fn((name, props) => ({ name, props })) }), {
  virtual: true,
});

// one widget of each name listed here is on the home screen
let mockPlaced: string[] = [];
const mockDrawn = jest.fn();
jest.mock('react-native-android-widget', () => ({
  requestWidgetUpdate: jest.fn(async ({ widgetName, renderWidget }) => {
    if (mockPlaced.includes(widgetName))
      mockDrawn(widgetName, await renderWidget({ widgetName, width: 160, height: 160 }));
  }),
}));

const run = (p: Partial<WidgetTaskHandlerProps>) => {
  const renderWidget = jest.fn();
  const widgetInfo = { widgetName: 'Glass', widgetId: 1, width: 70, height: 160 };
  return widgetTask({
    widgetInfo,
    widgetAction: 'WIDGET_UPDATE',
    renderWidget,
    ...p,
  } as WidgetTaskHandlerProps).then(() => renderWidget);
};

// the typings allow no write to OS
const platform = Platform as { OS: string };
const os = platform.OS;
let warn: jest.SpyInstance;
beforeEach(() => {
  platform.OS = 'android';
  mockPlaced = [];
  mockDbFails = false;
  jest.clearAllMocks();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  setSetting(appDb, 'onboarded', true);
  setSetting(appDb, 'theme', 'system');
});
afterEach(() => {
  platform.OS = os;
  warn.mockRestore();
});

it('draws both looks for the system theme, only the chosen one otherwise', async () => {
  const both = await run({ widgetAction: 'WIDGET_ADDED' });
  expect(both).toHaveBeenCalledWith({
    light: { name: 'Glass', props: expect.objectContaining({ c: palettes.paper, width: 70 }) },
    dark: { name: 'Glass', props: expect.objectContaining({ c: palettes.night }) },
  });
  setSetting(appDb, 'theme', 'night');
  const one = await run({ widgetAction: 'WIDGET_RESIZED' });
  expect(one.mock.calls[0][0].props).toMatchObject({ c: palettes.night, data: { gym: {} } });
});

it('wears the look picked for widgets, whatever the app theme is', async () => {
  setSetting(appDb, 'widgets', { look: 'smoked', ember: 'longest', heat: 'dsa' });
  const drawn = await run({});
  expect(drawn.mock.calls[0][0].props.c).toBe(widgetPalettes.smoked);
  setSetting(appDb, 'widgets', { look: 'app', ember: 'longest', heat: 'dsa' });
});

it('writes a tap, then redraws every placed widget with the new number', async () => {
  mockPlaced = ['Glass', 'Chronograph'];
  await run({ widgetAction: 'WIDGET_CLICK', clickActionData: { type: 'water', ml: 250 } });
  expect(appDb.select().from(schema.waterEntries).all()).toHaveLength(1);
  expect(mockDrawn.mock.calls.map(([n, v]) => [n, v.light.props.data.water.ml])).toEqual([
    ['Chronograph', 250],
    ['Glass', 250],
  ]);
});

it('shows the open-the-app tile when the db cannot be read, and never rejects', async () => {
  mockDbFails = true;
  const drawn = await run({});
  expect(drawn.mock.calls[0][0].light.props.data).toBeNull();
  mockPlaced = ['Glass'];
  await run({ widgetAction: 'WIDGET_CLICK', clickActionData: { type: 'water', ml: 250 } });
  expect(mockDrawn.mock.calls[0][1].light.props.data).toBeNull();

  jest.mocked(draw).mockImplementationOnce(() => {
    throw new Error('bad svg');
  });
  await expect(run({})).resolves.toBeDefined();
});

it('ignores removed and unknown widgets', async () => {
  const info = { widgetName: 'Nope', widgetId: 2, width: 1, height: 1 };
  expect(await run({ widgetAction: 'WIDGET_DELETED' })).not.toHaveBeenCalled();
  expect(
    await run({ widgetInfo: info as WidgetTaskHandlerProps['widgetInfo'] }),
  ).not.toHaveBeenCalled();
});

it('refresh: draws nothing with no widget placed, warns once on failure, skips iOS', async () => {
  await refreshWidgets();
  expect(requestWidgetUpdate).toHaveBeenCalledTimes(WIDGET_NAMES.length);
  expect(draw).not.toHaveBeenCalled();

  jest.mocked(requestWidgetUpdate).mockRejectedValueOnce(new Error('no launcher'));
  jest.mocked(requestWidgetUpdate).mockRejectedValueOnce(new Error('no launcher'));
  await refreshWidgets();
  expect(warn).toHaveBeenCalledTimes(1);

  jest.clearAllMocks();
  platform.OS = 'ios';
  await refreshWidgets();
  expect(requestWidgetUpdate).not.toHaveBeenCalled();
});

it('useWidgetRefresh: one redraw per burst of relevant writes, and one on leaving the app', async () => {
  jest.useFakeTimers();
  let onState: (s: 'active' | 'background') => void = () => {};
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, l) => {
    onState = l as typeof onState;
    return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
  });
  const { unmount } = await renderHook(() => useWidgetRefresh());
  const refreshes = () => jest.mocked(requestWidgetUpdate).mock.calls.length / WIDGET_NAMES.length;
  const wait = () => act(async () => void jest.advanceTimersByTime(2000));
  await wait();
  expect(refreshes()).toBe(1);

  mockChanged({ tableName: 'water_entries' });
  mockChanged({ tableName: 'settings' });
  mockChanged({ tableName: 'body_metrics' });
  await wait();
  expect(refreshes()).toBe(2);

  mockChanged({ tableName: 'body_metrics' });
  await wait();
  expect(refreshes()).toBe(2);

  mockChanged({ tableName: 'water_entries' });
  await act(async () => onState('background'));
  await wait();
  expect(refreshes()).toBe(3);
  await unmount();
  jest.useRealTimers();
});
