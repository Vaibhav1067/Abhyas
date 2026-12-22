import { StyleSheet, View } from 'react-native';

import { type DayScore, enabledParts, SCORE_PARTS } from '@/domain/dayscore';
import type { Modules } from '@/domain/settings';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { DotGrid } from '@/ui/DotGrid';
import { DotNumber } from '@/ui/DotNumber';
import { HairlineList } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';

const s = strings.insights;

/** Today's score as a hundred dots, then what each part gave and what was left out. */
export function ScoreTile({ score, parts, modules }: DayScore & { modules: Modules }) {
  const left = enabledParts(modules).filter((k) => !parts[k]);
  return (
    <View style={styles.wrap}>
      <BentoTile rows={2} accessibilityLabel={score === null ? s.noScore : s.scoreLabel(score)}>
        <View style={styles.hero}>
          <View style={styles.left}>
            <Text variant="label" color="onTile2">
              {s.score}
            </Text>
            <View style={styles.bottom}>
              <DotNumber value={score ?? '-'} size={64} color="onTile" />
              <Text variant="label" color="onTile2">
                {score === null ? s.noScore : s.of100}
              </Text>
            </View>
          </View>
          <DotGrid total={100} lit={score ?? 0} columns={10} size={10} gap={4} litColor="accent" />
        </View>
      </BentoTile>
      <HairlineList>
        {SCORE_PARTS.flatMap((k) => {
          const p = parts[k];
          if (!p) return [];
          const amount = s.amount[k](Math.round(p.done), p.of);
          return (
            <View
              key={k}
              accessible
              accessibilityLabel={`${s.parts[k]}: ${amount}, ${s.pct(p.pct)}, ${s.share(p.share)}`}
              style={styles.row}
            >
              <View style={styles.left}>
                <Text variant="body">{s.parts[k]}</Text>
                <Text variant="caption" color="ink2" numberOfLines={1}>
                  {amount}
                </Text>
              </View>
              <View style={styles.right}>
                <Text variant="verb" tabular>
                  {s.pct(p.pct)}
                </Text>
                <Text variant="caption" color="ink2">
                  {s.share(p.share)}
                </Text>
              </View>
            </View>
          );
        })}
      </HairlineList>
      {score !== null && left.length ? (
        <Text variant="caption" color="ink2">
          {s.left(left.map((k) => s.parts[k]).join(', '))}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  hero: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  left: { flex: 1, alignSelf: 'stretch', justifyContent: 'center' },
  bottom: { marginTop: 'auto' },
  row: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  right: { alignItems: 'flex-end' },
});
