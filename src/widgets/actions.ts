import type { ClickActionProps } from 'react-native-android-widget';

import type { WidgetAction } from './types';

/** Spread on a library widget to make it tappable; everything but `open` runs without opening the app. */
export const tap = (a: WidgetAction): ClickActionProps =>
  a.type === 'open'
    ? { clickAction: 'OPEN_URI', clickActionData: { uri: `abhyas://${a.path.slice(1)}` } }
    : { clickAction: a.type, clickActionData: a };
