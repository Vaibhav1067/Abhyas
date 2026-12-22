import { addDatabaseChangeListener } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { AppState, FlatList, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_NAME } from '@/config/app';
import {
  type AppSettings,
  EMBER_STREAKS,
  HEAT_SOURCES,
  type Modules,
  WIDGET_LOOKS,
} from '@/domain/settings';
import { attempt } from '@/features/fuel/attempt';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { Chip, ChipRow } from '@/ui/Choice';
import { Separator } from '@/ui/HairlineList';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useToday } from '@/utils/useToday';
import { widgetPalettes } from '@/widgets/look';
import { WIDGET_TABLES } from '@/widgets/ops';
import { readView } from '@/widgets/refresh';
import { WIDGET_NAMES, type WidgetData, type WidgetName } from '@/widgets/types';

import { BackHeader, Section } from './components/Section';
import { WidgetPreviewRow } from './components/WidgetPreviewRow';
import { setSetting, useSettings } from './repo';

const s = strings.settings.widgets;
/** One write can touch many rows; read once after them. */
const SETTLE_MS = 100;

/** What the home screen would show right now, read again after a relevant write or a time away. */
function useWidgetData(): WidgetData | null {
  const [data, setData] = useState(() => readView(Date.now()).data);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = addDatabaseChangeListener((e) => {
      if (!WIDGET_TABLES.has(e.tableName)) return;
      clearTimeout(timer);
      timer = setTimeout(() => setData(readView(Date.now()).data), SETTLE_MS);
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') setData(readView(Date.now()).data);
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
      app.remove();
    };
  }, []);
  return data;
}

function Choices<T extends string>({
  label,
  options,
  labels,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text variant="label" color="ink2">
        {label}
      </Text>
      <ChipRow>
        {options.map((o) => (
          <Chip
            key={o}
            role="radio"
            label={labels[o]}
            selected={o === value}
            onPress={() => onChange(o)}
          />
        ))}
      </ChipRow>
    </View>
  );
}

function Gallery({ widgets, modules }: { widgets: AppSettings['widgets']; modules: Modules }) {
  const { c, name: theme } = useTheme();
  const insets = useSafeAreaInsets();
  const data = useWidgetData();
  const look = widgets.look === 'app' ? theme : widgets.look;
  const save = (patch: Partial<AppSettings['widgets']>) =>
    attempt(() => setSetting('widgets', { ...widgets, ...patch }));
  const heatSources = HEAT_SOURCES.filter((k) => modules[k]);

  const picker = (name: WidgetName) => {
    if (name === 'Ember')
      return (
        <Choices
          label={s.ember}
          options={EMBER_STREAKS.filter((k) => k === 'longest' || modules[k])}
          labels={s.follows}
          value={widgets.ember}
          onChange={(ember) => save({ ember })}
        />
      );
    if (name === 'Heatmap' && heatSources.length)
      return (
        <Choices
          label={s.heat}
          options={heatSources}
          labels={s.follows}
          value={widgets.heat}
          onChange={(heat) => save({ heat })}
        />
      );
    return null;
  };

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={WIDGET_NAMES}
        keyExtractor={(name) => name}
        // each preview is a bitmap: keep only the ones near the screen
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        windowSize={3}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={{
          paddingHorizontal: bento.side,
          paddingBottom: insets.bottom + space.xl,
        }}
        ListHeaderComponent={
          <View style={styles.header}>
            <BackHeader title={s.title} />
            <Choices
              label={s.look}
              options={WIDGET_LOOKS}
              labels={s.looks}
              value={widgets.look}
              onChange={(next) => save({ look: next })}
            />
            <Section label={s.howTo}>
              {s.steps(APP_NAME).map((step, i) => (
                <Text key={step}>{`${i + 1}. ${step}`}</Text>
              ))}
            </Section>
          </View>
        }
        renderItem={({ item }) => (
          <WidgetPreviewRow
            name={item}
            data={data}
            palette={widgetPalettes[look]}
            seeThrough={look === 'smoked'}
          >
            {picker(item)}
          </WidgetPreviewRow>
        )}
      />
    </View>
  );
}

/** Settings → Widgets: every home-screen widget with the user's own data, and how they look. */
export function WidgetsScreen() {
  const { settings, loaded } = useSettings();
  const today = useToday();
  if (Platform.OS === 'android' && loaded)
    // a new day is a new set of numbers
    return <Gallery key={today} widgets={settings.widgets} modules={settings.modules} />;
  return (
    <Screen>
      <BackHeader title={s.title} />
      {Platform.OS === 'android' ? null : <Text color="ink2">{s.androidOnly}</Text>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { gap: space.xs, marginBottom: space.xs },
  choices: { gap: space.xs },
});
