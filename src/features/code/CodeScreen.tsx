import { router } from 'expo-router';
import { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { firstSolved, solvedPerDay, solvedSplit, topicStats } from '@/domain/code';
import { burnUp, dailyAsk, dsaStreak, heatLevels, pace } from '@/domain/pace';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { DotNumber } from '@/ui/DotNumber';
import { HairlineList, Row } from '@/ui/HairlineList';
import { PaperMountain } from '@/ui/PaperMountain';
import { Screen } from '@/ui/Screen';
import type { SheetRef } from '@/ui/Sheet';
import { Sticker } from '@/ui/Sticker';
import { Headline, Text } from '@/ui/Text';
import { useToday } from '@/utils/useToday';

import { LeetcodeRows } from './components/LeetcodeRows';
import { ProgressSheet } from './components/ProgressSheet';
import { useDsaPlan, useLogs, useRevisits, useSheet, useTags } from './repo';

/** as many as fit the sheet on a small phone */
const HEAT_WEEKS = 23;

/** Code: the mountain, a line about the pace, the way to log, then a quiet list of everything else. */
export function CodeScreen() {
  const today = useToday();
  const { settings } = useSettings();
  const { logs } = useLogs();
  const plan = useDsaPlan(today);
  const { items: revisits } = useRevisits();
  const { tags } = useTags();
  const { items: sheet } = useSheet();
  const stats = useRef<SheetRef>(null);

  const before = settings.dsaSolvedBefore;
  const s = useMemo(() => {
    const split = solvedSplit(logs);
    const perDay = solvedPerDay(logs);
    const solved = before + split.total;
    const p = { target: plan.target, startDay: plan.startDay, targetDay: plan.targetDay, today };
    const logsPerDay = new Map<string, number>();
    for (const l of logs) logsPerDay.set(l.day, (logsPerDay.get(l.day) ?? 0) + 1);
    const solvedIds = new Set([...firstSolved(logs).keys()]);
    return {
      split,
      solved,
      pace: pace({ ...p, solved, solvedToday: perDay.get(today) ?? 0, startSolved: before }),
      burn: burnUp({ ...p, startSolved: before }, perDay),
      streak: dsaStreak(new Set(logsPerDay.keys()), today),
      heat: heatLevels(logsPerDay, today, HEAT_WEEKS),
      weak: topicStats(logs, tags).filter((t) => t.weak).length,
      sheetDone: sheet.filter((i) => solvedIds.has(i.problemId)).length,
      todayDone: perDay.get(today) ?? 0,
      lastLogAt: logs.reduce((m, l) => Math.max(m, l.updatedAt), 0),
      slugs: new Set(logs.flatMap((l) => (l.slug ? [l.slug] : []))),
    };
  }, [logs, before, plan.target, plan.startDay, plan.targetDay, today, tags, sheet]);
  const due = revisits.filter((r) => r.dueDay <= today).length;

  const pc = s.pace;
  const status =
    pc.status === 'ahead'
      ? strings.code.status.ahead(pc.delta)
      : pc.status === 'behind'
        ? strings.code.status.behind(-pc.delta)
        : strings.code.status[pc.status];
  const log = () => router.push('/code/log');

  // the summit reached: nothing is left to pace
  const paceLine =
    pc.status === 'done'
      ? status
      : [
          status,
          strings.code.todayOf(s.todayDone, dailyAsk(pc)),
          pc.daysLeft > 0 && strings.code.daysLeft(pc.daysLeft),
        ]
          .filter(Boolean)
          .join(' · ');

  return (
    <Screen
      overlay={
        <ProgressSheet
          ref={stats}
          split={s.split}
          streak={s.streak}
          heat={s.heat}
          weeks={HEAT_WEEKS}
          perDay={pc.status === 'done' ? null : pc.perDay}
          burn={s.burn}
          solved={s.solved}
        />
      }
    >
      <View style={styles.header}>
        <Headline>{strings.code.title}</Headline>
      </View>
      <BentoTile
        tone="map"
        rows={5}
        clip
        accessibilityLabel={strings.code.campLabel(s.solved, plan.target)}
      >
        <PaperMountain camp={s.solved} summit={plan.target} />
        {due > 0 ? <Sticker label={strings.stickers.reviewDue(due)} tilt={-5} delay={800} /> : null}
        {/* a finger that lands on the number turns the mountain too */}
        <View style={[styles.bottom, styles.right]} pointerEvents="none">
          <DotNumber value={s.solved} size={72} />
          <Text variant="label">{strings.code.camp(plan.target)}</Text>
        </View>
      </BentoTile>

      <Text color="ink2" style={styles.pace}>
        {paceLine}
      </Text>
      <Button label={strings.code.log} tone="dsaTile" onTone="onTile" onPress={log} />

      <View style={styles.more}>
        <HairlineList>
          <Row
            title={strings.code.revisit}
            trailing={due ? strings.code.due(due) : undefined}
            onPress={() => router.push('/code/revisit')}
          />
          <Row
            title={strings.code.topics}
            trailing={s.weak ? strings.code.weakTopics(s.weak) : undefined}
            onPress={() => router.push('/code/topics')}
          />
          <Row
            title={strings.code.sheet}
            trailing={s.sheetDone ? `${s.sheetDone} / ${sheet.length}` : undefined}
            accessibilityLabel={`${strings.code.sheet}, ${strings.sheet.progress(s.sheetDone, sheet.length)}`}
            onPress={() => router.push('/code/sheet')}
          />
          <Row title={strings.code.prep} onPress={() => router.push('/code/prep')} />
          <Row
            title={strings.code.progress}
            trailing={s.streak > 1 ? strings.code.streakOf(s.streak) : undefined}
            onPress={() => stats.current?.present()}
          />
          <Row
            title={strings.code.all}
            trailing={logs.length ? String(logs.length) : undefined}
            onPress={() => router.push('/code/logs')}
          />
        </HairlineList>
      </View>

      {settings.leetcodeUser ? (
        <LeetcodeRows
          key={settings.leetcodeUser}
          username={settings.leetcodeUser}
          sync={settings.leetcodeSync}
          solvedBefore={before}
          loggedSolved={s.split.total}
          loggedSlugs={s.slugs}
          lastLogAt={s.lastLogAt}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: space.xs, marginTop: space.lg },
  bottom: { marginTop: 'auto' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  pace: { marginVertical: space.sm, textAlign: 'center' },
  more: { marginTop: space.md },
});
