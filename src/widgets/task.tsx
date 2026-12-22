/** Runs when Android adds, updates or resizes a widget, or one is tapped; the app may be closed. */
import type { WidgetTaskHandler } from 'react-native-android-widget';

import { applyWidgetAction } from './ops';
import { appDb, readView, refreshWidgets, renderView } from './refresh';
import { WIDGET_NAMES } from './types';

/** Must never reject: Android would keep the task open until it times out. */
export const widgetTask: WidgetTaskHandler = async ({
  widgetInfo,
  widgetAction,
  clickActionData,
  renderWidget,
}) => {
  if (widgetAction === 'WIDGET_DELETED') return;
  if (widgetAction === 'WIDGET_CLICK') {
    try {
      applyWidgetAction(appDb(), clickActionData, Date.now());
    } catch (e) {
      console.warn('[widgets] tap failed', e);
    }
    // the others show the same numbers
    await refreshWidgets();
    return;
  }
  const name = WIDGET_NAMES.find((n) => n === widgetInfo.widgetName);
  if (!name) return;
  try {
    renderWidget(renderView(name, widgetInfo, readView(Date.now())));
  } catch (e) {
    console.warn('[widgets] draw failed', e);
  }
};
