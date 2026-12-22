import { type ReactNode, useCallback } from 'react';
import { Alert, StyleSheet, useWindowDimensions, View } from 'react-native';
import { requestPinWidget, WidgetPreview } from 'react-native-android-widget';

import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, type ColorTokens, paper, space } from '@/theme/tokens';
import { Chip } from '@/ui/Choice';
import { Text } from '@/ui/Text';
import { draw } from '@/widgets/draw';
import type { WidgetData, WidgetName } from '@/widgets/types';

const s = strings.settings.widgets;

/** Home-screen cells across and down; the same as targetCellWidth/Height in app.json. */
export const WIDGET_CELLS: Record<WidgetName, readonly [cols: number, rows: number]> = {
  ProteinDial: [2, 2],
  Chronograph: [4, 2],
  Rituals: [4, 2],
  Climb: [2, 2],
  Glass: [1, 2],
  QuickPad: [2, 2],
  Brief: [4, 2],
  Ember: [1, 1],
  GymWeek: [4, 1],
  NextUp: [2, 1],
  Moon: [2, 2],
  Heatmap: [4, 2],
  Mochi: [2, 2],
};

/** Measured on the Pixel launcher: 18 dp between widgets, cells 1.275 times as tall as wide. */
const CELL_GAP = 18;
const CELL_RATIO = 1.275;
const MAX_FULL_WIDTH = 400;

/** Bright bands standing in for a wallpaper, so the see-through look has something behind it. */
function Wallpaper() {
  return (
    <View style={[StyleSheet.absoluteFill, styles.bands]}>
      {([paper.lava, paper.sticker, paper.dsa, paper.session, paper.habit] as const).map(
        (color) => (
          <View key={color} style={[styles.fill, { backgroundColor: color }]} />
        ),
      )}
    </View>
  );
}

async function pin(widgetName: WidgetName) {
  const asked = await requestPinWidget({ widgetName }).catch((e: unknown) => {
    console.warn('[widgets] pin failed', e);
    return false;
  });
  if (!asked) Alert.alert(s.addFailed, s.addFailedNote);
}

/** One widget as the launcher will draw it, with what it is and a way to add it. */
export function WidgetPreviewRow({
  name,
  data,
  palette,
  seeThrough,
  children,
}: {
  name: WidgetName;
  data: WidgetData | null;
  palette: ColorTokens;
  seeThrough: boolean;
  /** what this widget follows, if there is a choice */
  children?: ReactNode;
}) {
  const { c } = useTheme();
  const window = useWindowDimensions();
  const [cols, rows] = WIDGET_CELLS[name];
  const full = Math.min(window.width - 2 * bento.side - 2 * space.xs, MAX_FULL_WIDTH);
  const cell = (full + CELL_GAP) / 4;
  const width = Math.floor(cols * cell - CELL_GAP);
  const height = Math.floor(rows * cell * CELL_RATIO - CELL_GAP);
  // the library redraws whenever this function changes, so it may only change with what it draws
  const renderWidget = useCallback(
    (size: { width: number; height: number }) => draw(name, { data, c: palette, ...size }),
    [name, data, palette],
  );
  const { title, about } = s.items[name];
  const wide = cols === 4;

  return (
    <View style={styles.item}>
      <View style={wide ? styles.stacked : styles.beside}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${title}. ${about}`}
          // a plain wallpaper: some widgets are the colour of this screen
          style={[styles.stage, { backgroundColor: c.dotOff }]}
        >
          {seeThrough ? <Wallpaper /> : null}
          {/* a preview has the widget's own buttons in it: they must not log anything here */}
          <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
            <WidgetPreview renderWidget={renderWidget} width={width} height={height} />
          </View>
        </View>
        <View style={wide ? styles.wideText : styles.text}>
          <View style={wide && styles.fill}>
            <Text variant="verb">{title}</Text>
            <Text variant="caption" color="ink2" accessibilityLabel={s.sizeLabel(cols, rows)}>
              {s.size(cols, rows)}
            </Text>
            <Text variant="caption" color="ink2">
              {about}
            </Text>
          </View>
          <Chip
            role="button"
            label={s.add}
            selected={false}
            accessibilityLabel={s.addLabel(title)}
            onPress={() => void pin(name)}
            style={!wide && styles.add}
          />
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bands: { flexDirection: 'row' },
  item: { gap: space.sm, paddingVertical: space.md },
  stacked: { gap: space.xs },
  beside: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stage: {
    alignSelf: 'flex-start',
    padding: space.xs,
    borderRadius: bento.radius + space.xs,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  text: { flex: 1, gap: space.xs },
  wideText: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  add: { alignSelf: 'flex-start' },
});
