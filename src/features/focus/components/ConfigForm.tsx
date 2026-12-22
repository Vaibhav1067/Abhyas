import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FOCUS_LIMITS, type FocusConfig } from '@/domain/focus';
import { attempt } from '@/features/fuel/attempt';
import { setSetting } from '@/features/settings/repo';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';

const f = strings.focus;
const KEYS = ['focusMin', 'shortBreakMin', 'longBreakMin', 'longEvery'] as const;

/** Phase lengths and the long-break rhythm; every step is saved at once. */
export function ConfigForm({ initial }: { initial: FocusConfig }) {
  const [config, setConfig] = useState(initial);
  function set(key: (typeof KEYS)[number], n: number) {
    const next = { ...config, [key]: n };
    setConfig(next);
    attempt(() => setSetting('focusConfig', next));
  }
  return (
    <View style={styles.form}>
      {KEYS.map((key) => (
        <View key={key} style={styles.row}>
          <Text variant="body" style={styles.label}>
            {f.config[key]}
          </Text>
          <Stepper
            value={config[key]}
            onChange={(n) => set(key, n)}
            min={FOCUS_LIMITS[key].min}
            max={FOCUS_LIMITS[key].max}
            accessibilityLabel={`${f.config[key]}, ${key === 'longEvery' ? f.roundsUnit : f.min}`}
          />
        </View>
      ))}
      <Text variant="caption" color="ink2">
        {f.settingsNote}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  label: { flex: 1 },
});
