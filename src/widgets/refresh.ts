/** Draws the placed widgets from the DB. Android only; everywhere else it does nothing. */
import { addDatabaseChangeListener } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import {
  requestWidgetUpdate,
  type WidgetInfo,
  type WidgetRepresentation,
} from 'react-native-android-widget';

import type * as Client from '@/db/client';
import type { AppSettings } from '@/domain/settings';
import { palettes, type ThemeName } from '@/theme/tokens';
import { useToday } from '@/utils/useToday';

import { draw } from './draw';
import { readWidgetData, readWidgetTheme, WIDGET_TABLES } from './ops';
import { WIDGET_NAMES, type WidgetData, type WidgetName } from './types';

/** Long enough to gather a burst of taps or a whole restore into one redraw. */
const DEBOUNCE_MS = 1500;

/**
 * The app's own connection, which is also the one the app uses while it is open: the widget task runs
 * in the same JS runtime, so writes queue up and reach the live queries. Required on use, because
 * importing it opens the file, and a failure there must not stop the entry file.
 *
 * Never migrate or turn foreign keys on from a widget: `useDatabase` may still have to migrate in
 * this process, and with keys on, rebuilding a table would delete its children.
 */
export const appDb = () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('@/db/client') as typeof Client).db;

export type WidgetView = { theme: AppSettings['theme']; data: WidgetData | null };

/** Never throws: with no db, or one that still has to migrate, the widgets ask to open the app. */
export function readView(now: number): WidgetView {
  let theme: WidgetView['theme'] = 'system';
  try {
    const d = appDb();
    theme = readWidgetTheme(d);
    return { theme, data: readWidgetData(d, now) };
  } catch (e) {
    console.warn('[widgets] read failed', e);
    return { theme, data: null };
  }
}

export function renderView(
  name: WidgetName,
  { width, height }: Pick<WidgetInfo, 'width' | 'height'>,
  { theme, data }: WidgetView,
): WidgetRepresentation {
  const look = (palette: ThemeName) => draw(name, { data, c: palettes[palette], width, height });
  return theme === 'system' ? { light: look('paper'), dark: look('night') } : look(theme);
}

/** Redraws every placed widget. With none on the home screen it reads and draws nothing. */
export async function refreshWidgets(): Promise<void> {
  if (Platform.OS !== 'android') return;
  let view: WidgetView | undefined;
  try {
    await Promise.all(
      WIDGET_NAMES.map((widgetName) =>
        requestWidgetUpdate({
          widgetName,
          renderWidget: (info) => renderView(widgetName, info, (view ??= readView(Date.now()))),
        }),
      ),
    );
  } catch (e) {
    console.warn('[widgets] refresh failed', e);
  }
}

/**
 * Mounted once at the app root, after the DB is ready. Redraws on start, on a new day, after
 * relevant writes (a theme change is one: it is a setting) and when the app goes to the background.
 */
export function useWidgetRefresh() {
  const today = useToday();
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refreshWidgets(), DEBOUNCE_MS);
    };
    soon();
    const data = addDatabaseChangeListener((e) => {
      if (WIDGET_TABLES.has(e.tableName)) soon();
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') return;
      // timers stop in the background: draw now, the home screen is what the user sees next
      clearTimeout(timer);
      void refreshWidgets();
    });
    return () => {
      clearTimeout(timer);
      data.remove();
      app.remove();
    };
  }, [today]);
}
