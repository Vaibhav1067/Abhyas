/** The looks a widget can wear (Settings → Widgets). The home screen and the gallery both draw here. */
import type { WidgetRepresentation } from 'react-native-android-widget';

import type { AppSettings, WidgetLook } from '@/domain/settings';
import { withAlpha } from '@/theme/color';
import { type ColorTokens, night, palettes } from '@/theme/tokens';

import { draw } from './draw';
import type { WidgetData, WidgetName } from './types';

// rgba(), not 8-digit hex: styles, androidsvg and react-native-svg all read it the same way.
// At 80 % the big red streak still has 3:1 over a white wallpaper.
const smoke = withAlpha(night.bg, 0.8);
/** unlit dots and lines have to show on whatever grey the wallpaper leaves */
const faint = withAlpha(night.ink, 0.22);

const smoked: ColorTokens = {
  ...night,
  bg: smoke,
  tile: smoke,
  tileHi: smoke,
  proteinTile: smoke,
  dsaTile: smoke,
  waterTile: smoke,
  habitTile: smoke,
  inkTile: smoke,
  map: smoke,
  // sessionTile stays Night's solid light one: it also fills marks (lit dots, days trained)
  // lighter than Night's, which are too dim once the tile turns grey
  ink2: '#B4B4B4',
  onTile2: '#B4B4B4',
  alertText: '#FF9494',
  dotOff: faint,
  separator: faint,
};

export const widgetPalettes: Record<Exclude<WidgetLook, 'app'>, ColorTokens> = {
  ...palettes,
  smoked,
};

/** `app` follows the app's theme: with 'system' Android picks between the light and dark drawing. */
export function renderLook(
  name: WidgetName,
  data: WidgetData | null,
  look: WidgetLook,
  theme: AppSettings['theme'],
  width: number,
  height: number,
): WidgetRepresentation {
  const wear = (c: ColorTokens) => draw(name, { data, c, width, height });
  const worn = look === 'app' ? theme : look;
  return worn === 'system'
    ? { light: wear(widgetPalettes.paper), dark: wear(widgetPalettes.night) }
    : wear(widgetPalettes[worn]);
}
