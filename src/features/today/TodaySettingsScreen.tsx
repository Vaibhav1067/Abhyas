import { ArrowDown, ArrowUp, type Icon } from 'phosphor-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { availableSections, moveSection, type SectionKey } from '@/domain/today';
import { attempt, done } from '@/features/fuel/attempt';
import { ToggleLine } from '@/features/settings/components/NotificationsEditor';
import { BackHeader, Section } from '@/features/settings/components/Section';
import { setSetting, useSettings } from '@/features/settings/repo';
import { useDraft } from '@/features/settings/useDraft';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Toggle } from '@/ui/Choice';
import { Field } from '@/ui/Field';
import { HairlineList } from '@/ui/HairlineList';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { refreshWeather } from './useWeather';

const t = strings.todaySettings;
const w = strings.weather;

function MoveButton({
  icon: Glyph,
  label,
  disabled,
  onPress,
}: {
  icon: Icon;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <PressableScale
      haptic
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={[styles.move, disabled && styles.dim]}
    >
      <Glyph size={20} weight="bold" color={c.ink} />
    </PressableScale>
  );
}

function SectionsEditor() {
  const { settings } = useSettings();
  const { todayLayout: layout, modules } = settings;
  const keys = availableSections(layout.order, modules);

  const move = (key: SectionKey, dir: -1 | 1) =>
    attempt(() =>
      setSetting('todayLayout', { ...layout, order: moveSection(layout.order, modules, key, dir) }),
    );
  const show = (key: SectionKey, on: boolean) => {
    const others = layout.hidden.filter((k) => k !== key);
    attempt(() => setSetting('todayLayout', { ...layout, hidden: on ? others : [...others, key] }));
  };

  return (
    <Section label={t.sections} note={t.sectionsNote}>
      <HairlineList>
        {keys.map((key, i) => {
          const name = t.names[key];
          return (
            <View key={key} style={styles.row}>
              <Text variant="verb" style={styles.flex} numberOfLines={1}>
                {name}
              </Text>
              <MoveButton
                icon={ArrowUp}
                label={t.up(name)}
                disabled={i === 0}
                onPress={() => move(key, -1)}
              />
              <MoveButton
                icon={ArrowDown}
                label={t.down(name)}
                disabled={i === keys.length - 1}
                onPress={() => move(key, 1)}
              />
              <Toggle
                value={!layout.hidden.includes(key)}
                onChange={(on) => show(key, on)}
                accessibilityLabel={t.show(name)}
              />
            </View>
          );
        })}
      </HairlineList>
    </Section>
  );
}

function WeatherEditor() {
  const { settings } = useSettings();
  const { weather, weatherCache } = settings;
  const [status, setStatus] = useState<'checking' | 'notFound' | 'failed' | null>(null);

  async function saveCity(text: string) {
    const city = text.trim();
    if (city === weather.city) return;
    setStatus(null);
    if (!done(() => setSetting('weather', { ...weather, city })) || !city || !weather.on) return;
    setStatus('checking');
    const r = await refreshWeather(city).catch(() => null);
    setStatus(r?.ok ? null : r?.reason === 'notFound' ? 'notFound' : 'failed');
  }

  const { draft, change, commit } = useDraft((text) => void saveCity(text));

  const reading = weatherCache?.city === weather.city ? weatherCache : null;
  return (
    <Section label={w.title} note={w.note}>
      <ToggleLine
        label={w.toggle}
        value={weather.on}
        onChange={(on) => attempt(() => setSetting('weather', { ...weather, on }))}
      />
      {weather.on ? (
        <Field
          label={w.city}
          value={draft ?? weather.city}
          onChangeText={change}
          onEndEditing={commit}
          placeholder={w.cityPlaceholder}
          maxLength={60}
          autoCorrect={false}
          returnKeyType="done"
          error={status === 'notFound' ? w.notFound : undefined}
          hint={
            status === 'checking'
              ? w.checking
              : status === 'failed'
                ? w.failed
                : reading
                  ? w.now(reading.tempC, reading.place)
                  : undefined
          }
        />
      ) : null}
    </Section>
  );
}

/** Settings → Today: which sections show, their order, Mochi, and the optional weather. */
export function TodaySettingsScreen() {
  const { settings } = useSettings();
  return (
    <Screen>
      <BackHeader title={t.title} />
      <SectionsEditor />
      <ToggleLine
        label={t.mochi}
        value={settings.mochiOnToday}
        onChange={(on) => attempt(() => setSetting('mochiOnToday', on))}
      />
      <WeatherEditor />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 60 },
  flex: { flex: 1 },
  move: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.3 },
});
