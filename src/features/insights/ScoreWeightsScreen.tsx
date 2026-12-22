import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  enabledParts,
  MAX_WEIGHT,
  scoreWeightDefaults,
  type ScoreWeights,
  usableWeights,
} from '@/domain/dayscore';
import type { Modules } from '@/domain/settings';
import { attempt } from '@/features/fuel/attempt';
import { BackHeader } from '@/features/settings/components/Section';
import { setSetting, useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';

const s = strings.insights;
const STEP = 5;

function WeightsForm({ initial, modules }: { initial: ScoreWeights; modules: Modules }) {
  const [weights, setWeights] = useState(initial);
  function save(next: ScoreWeights) {
    setWeights(next);
    attempt(() => setSetting('scoreWeights', next));
  }
  const parts = enabledParts(modules);
  const used = usableWeights(weights, modules);
  const total = parts.reduce((t, k) => t + used[k], 0);
  return (
    <View style={styles.form}>
      {parts.map((k) => (
        <View key={k} style={styles.row}>
          <View style={styles.label}>
            <Text>{s.parts[k]}</Text>
            <Text variant="caption" color="ink2">
              {s.share(total ? Math.round((used[k] / total) * 100) : 0)}
            </Text>
          </View>
          <Stepper
            value={weights[k]}
            onChange={(n) => save({ ...weights, [k]: n })}
            step={STEP}
            min={0}
            max={MAX_WEIGHT}
            accessibilityLabel={s.weight(s.parts[k])}
          />
        </View>
      ))}
      {used === weights ? null : (
        <Text color="ink2" accessibilityLiveRegion="polite">
          {s.weightsZero}
        </Text>
      )}
      <Button
        label={s.weightsReset}
        tone="tile"
        onTone="ink"
        onPress={() => save(scoreWeightDefaults)}
      />
    </View>
  );
}

/** Settings → Day Score: how much each part counts; every step is saved at once. */
export function ScoreWeightsScreen() {
  const { settings, loaded } = useSettings();
  return (
    <Screen>
      <BackHeader title={s.weightsTitle} />
      <Text color="ink2">{s.weightsNote}</Text>
      {loaded ? <WeightsForm initial={settings.scoreWeights} modules={settings.modules} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md, marginTop: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  label: { flex: 1 },
});
