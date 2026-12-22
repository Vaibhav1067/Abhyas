import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert, type FlatListProps, Platform } from 'react-native';
import { requestPinWidget } from 'react-native-android-widget';

import { settingDefaults } from '@/domain/settings';
import { TodaySettingsScreen } from '@/features/today/TodaySettingsScreen';
import { strings } from '@/strings';
import { palettes } from '@/theme/tokens';
import { draw } from '@/widgets/draw';
import { widgetPalettes } from '@/widgets/look';
import { readView } from '@/widgets/refresh';
import { WIDGET_NAMES, type WidgetName } from '@/widgets/types';

import app from '../../../app.json';
import { WIDGET_CELLS, WidgetPreviewRow } from './components/WidgetPreviewRow';
import { setSetting, useSettings } from './repo';
import { WidgetsScreen } from './WidgetsScreen';

let mockChanged: (e: { tableName: string }) => void = () => {};
jest.mock('expo-sqlite', () => ({
  addDatabaseChangeListener: (l: typeof mockChanged) => {
    mockChanged = l;
    return { remove: jest.fn() };
  },
}));
jest.mock('expo-router', () => ({ router: { back: jest.fn() }, useFocusEffect: jest.fn() }));
// nothing has a height in Jest, so the real list would stop after its first rows
jest.mock('react-native/Libraries/Lists/FlatList', () => ({
  __esModule: true,
  default: ({ data, renderItem, ListHeaderComponent }: FlatListProps<string>) => {
    const { Fragment } = jest.requireActual('react');
    return (
      <>
        {ListHeaderComponent}
        {Array.from(data ?? [], (item) => (
          <Fragment key={item}>{renderItem?.({ item } as never)}</Fragment>
        ))}
      </>
    );
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@gorhom/bottom-sheet', () => ({ BottomSheetTextInput: () => null }));
jest.mock('@/services/notifications', () => ({}));
jest.mock('@/features/today/useWeather', () => ({ refreshWeather: jest.fn() }));
jest.mock('./repo', () => ({ useSettings: jest.fn(), setSetting: jest.fn() }));
jest.mock('@/widgets/draw', () => ({ draw: jest.fn() }));
jest.mock('@/widgets/refresh', () => ({ readView: jest.fn(() => ({ data: null })) }));
jest.mock('@/widgets/ops', () => ({ WIDGET_TABLES: new Set(['food_entries']) }));
// like the library's: draws when renderWidget changes, and its buttons call onClick
const mockTapped = jest.fn();
jest.mock('react-native-android-widget', () => {
  const { useEffect } = jest.requireActual('react');
  const { Pressable } = jest.requireActual('react-native');
  return {
    requestPinWidget: jest.fn(async () => true),
    WidgetPreview: ({
      renderWidget,
      width,
      height,
    }: {
      renderWidget: (size: { width: number; height: number }) => void;
      width: number;
      height: number;
    }) => {
      useEffect(() => renderWidget({ width, height }), [renderWidget, width, height]);
      return <Pressable testID="preview" onPress={mockTapped} />;
    },
  };
});

const s = strings.settings.widgets;
const drawn = jest.mocked(draw);
const on = (p: Partial<typeof settingDefaults> = {}) =>
  jest
    .mocked(useSettings)
    .mockReturnValue({ settings: { ...settingDefaults, ...p }, loaded: true });
const row = (name: WidgetName) => (
  <WidgetPreviewRow name={name} data={null} palette={palettes.night} seeThrough={false} />
);
beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  on();
});
afterEach(() => jest.restoreAllMocks());

it('sizes match app.json', () => {
  const plugin = app.expo.plugins.find((p) => p[0] === 'react-native-android-widget');
  const { widgets } = (plugin as unknown[])[1] as {
    widgets: { name: string; targetCellWidth: number; targetCellHeight: number }[];
  };
  expect(
    Object.fromEntries(widgets.map((w) => [w.name, [w.targetCellWidth, w.targetCellHeight]])),
  ).toEqual(WIDGET_CELLS);
});

it('lists all 13 widgets, each one labelled image', async () => {
  await render(<WidgetsScreen />);
  expect(screen.getAllByRole('image').map((el) => el.props.accessibilityLabel)).toEqual(
    WIDGET_NAMES.map((name) => `${s.items[name].title}. ${s.items[name].about}`),
  );
  expect(WIDGET_NAMES).toHaveLength(13);
});

it('the look is saved at once, and the previews follow it', async () => {
  const view = await render(<WidgetsScreen />);
  expect(drawn.mock.lastCall?.[1].c).toBe(widgetPalettes.paper);
  await fireEvent.press(screen.getByLabelText(s.looks.night));
  expect(setSetting).toHaveBeenCalledWith('widgets', { ...settingDefaults.widgets, look: 'night' });
  on({ widgets: { ...settingDefaults.widgets, look: 'night' } });
  await view.rerender(<WidgetsScreen />);
  expect(drawn.mock.lastCall?.[1].c).toBe(widgetPalettes.night);
});

it('redraws after a relevant write, and not on a plain re-render', async () => {
  jest.useFakeTimers();
  const view = await render(<WidgetsScreen />);
  const before = drawn.mock.calls.length;
  await view.rerender(<WidgetsScreen />);
  expect(drawn).toHaveBeenCalledTimes(before);
  const data = { brief: 'new' } as unknown as ReturnType<typeof readView>['data'];
  jest.mocked(readView).mockReturnValue({ data } as ReturnType<typeof readView>);
  await act(async () => {
    mockChanged({ tableName: 'gym_plates' });
    mockChanged({ tableName: 'food_entries' });
    mockChanged({ tableName: 'food_entries' });
    jest.runOnlyPendingTimers();
  });
  expect(readView).toHaveBeenCalledTimes(2);
  expect(drawn.mock.lastCall?.[1].data).toBe(data);
  jest.useRealTimers();
});

it('Ember and Heatmap offer only the modules that are on', async () => {
  const modules = { gym: false, protein: true, dsa: true, habits: false, deadlines: true };
  on({ modules });
  const view = await render(<WidgetsScreen />);
  const choices = (label: string) =>
    within(screen.getByLabelText(label))
      .getAllByRole('radio')
      .map((el) => el.props.accessibilityLabel);
  expect(choices(s.ember)).toEqual([s.follows.longest, s.follows.protein, s.follows.dsa]);
  expect(choices(s.heat)).toEqual([s.follows.dsa]);
  await fireEvent.press(screen.getByLabelText(s.follows.protein));
  expect(setSetting).toHaveBeenCalledWith('widgets', {
    ...settingDefaults.widgets,
    ember: 'protein',
  });

  on({ modules: { ...modules, dsa: false } });
  await view.rerender(<WidgetsScreen />);
  expect(screen.queryByLabelText(s.heat)).toBeNull();
});

it('a tap on a preview does nothing; Add asks the launcher, or points to the steps', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(row('Glass'));
  await fireEvent.press(screen.getByTestId('preview', { includeHiddenElements: true }));
  expect(mockTapped).not.toHaveBeenCalled();
  expect(setSetting).not.toHaveBeenCalled();

  const add = screen.getByLabelText(s.addLabel(s.items.Glass.title));
  await fireEvent.press(add);
  expect(requestPinWidget).toHaveBeenCalledWith({ widgetName: 'Glass' });
  expect(alert).not.toHaveBeenCalled();
  jest.mocked(requestPinWidget).mockResolvedValueOnce(false);
  await fireEvent.press(add);
  expect(alert).toHaveBeenCalledWith(s.addFailed, s.addFailedNote);
});

it('iOS: one calm line, nothing drawn or read', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await render(<WidgetsScreen />);
  expect(screen.getByText(s.androidOnly)).toBeTruthy();
  expect(readView).not.toHaveBeenCalled();
  expect(drawn).not.toHaveBeenCalled();
});

it('Today settings: Mochi can be switched off', async () => {
  await render(<TodaySettingsScreen />);
  await fireEvent(screen.getByLabelText(strings.todaySettings.mochi), 'valueChange', false);
  expect(setSetting).toHaveBeenCalledWith('mochiOnToday', false);
});
