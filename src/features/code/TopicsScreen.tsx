import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { topicStats } from '@/domain/code';
import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { useLogs, useTags } from './repo';

const t = strings.topics;
const WEAK_TILES = 4;

/** Topic coverage: the weakest topics as tiles to practise next, then every topic with its numbers. */
export function TopicsScreen() {
  const { logs, loaded } = useLogs();
  const { tags } = useTags();
  const stats = topicStats(logs, tags);
  const weak = stats
    .filter((s) => s.weak)
    .sort((a, b) => (a.avgConfidence ?? 0) - (b.avgConfidence ?? 0))
    .slice(0, WEAK_TILES);
  const pairs = [weak.slice(0, 2), weak.slice(2, 4)].filter((p) => p.length);

  return (
    <Screen>
      <BackHeader title={t.title} />
      {loaded && !logs.length ? (
        <EmptyState note={t.empty} onPress={() => router.push('/code/log')} />
      ) : null}
      {pairs.length ? (
        <Text variant="label" color="ink2" accessibilityRole="header">
          {t.practise}
        </Text>
      ) : null}
      {pairs.map((pair) => (
        <BentoRow key={pair[0].topic}>
          {pair.map((s) => (
            <BentoTile
              key={s.topic}
              tone="proteinTile"
              rows={2}
              accessibilityLabel={`${s.topic}: ${t.practiseNote(s.count, s.avgConfidence ?? 0)}`}
            >
              <Text variant="verb" color="onTile" numberOfLines={2}>
                {s.topic}
              </Text>
              <View style={styles.bottom}>
                <DotNumber value={(s.avgConfidence ?? 0).toFixed(1)} size={38} color="onTile" />
                <Text variant="caption" color="onTile2" numberOfLines={2}>
                  {t.practiseNote(s.count, s.avgConfidence ?? 0)}
                </Text>
              </View>
            </BentoTile>
          ))}
          {pair.length === 1 ? <View /> : null}
        </BentoRow>
      ))}
      <HairlineList>
        {stats.map((s) => (
          <Row
            key={s.topic}
            title={s.topic}
            subtitle={t.row(s.count, s.avgConfidence)}
            subtitleColor={s.weak ? 'alertText' : 'ink2'}
            trailing={s.weak ? t.weak : undefined}
          />
        ))}
      </HairlineList>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bottom: { marginTop: 'auto', gap: space.xxs },
});
