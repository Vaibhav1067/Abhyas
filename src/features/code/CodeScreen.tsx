import { router } from 'expo-router';
import { Trash } from 'phosphor-react-native';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { firstSolved, isSolved, solvedPerDay, solvedSplit, topicStats } from '@/domain/code';
import { burnUp, dsaStreak, heatLevels, pace } from '@/domain/pace';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { DotNumber } from '@/ui/DotNumber';
import { EmptyState } from '@/ui/EmptyState';
import { Heatmap } from '@/ui/Heatmap';
import { HairlineList, Row } from '@/ui/HairlineList';
import { LineChart } from '@/ui/LineChart';
import { Screen } from '@/ui/Screen';
import { Sticker } from '@/ui/Sticker';
import { SummitMap } from '@/ui/SummitMap';
import { Headline, Text } from '@/ui/Text';
import { UndoBar } from '@/ui/UndoBar';
import { useToday } from '@/utils/useToday';

import { LeetcodeTile } from './components/LeetcodeTile';
import { logSubtitle, logTitle } from './format';
import { useDsaPlan, useLogs, useRevisits, useSheet, useTags } from './repo';
import { useDeleteLog } from './useDeleteLog';

const HEAT_WEEKS = 15;
const RECENT = 5;

/** Code: the summit, the pace engine, today's target, streak, revisits and the way in to everything. */
export function CodeScreen() {
  const today = useToday();
  const { settings } = useSettings();
  const { logs, loaded } = useLogs();
  const plan = useDsaPlan(today);
  const { items: revisits } = useRevisits();
  const { tags } = useTags();
  const { items: sheet } = useSheet();
  const { undo, clearUndo, onDelete } = useDeleteLog();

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
  const lastPlan = s.burn.plan[Math.max(0, s.burn.actual.length - 1)] ?? 0;
  const log = () => router.push('/code/log');

  return (
    <Screen overlay={<UndoBar state={undo} onDone={clearUndo} />}>
      <View style={styles.header}>
        <Headline>{strings.code.title}</Headline>
      </View>
      <BentoTile
        tone="map"
        rows={5}
        clip
        accessibilityLabel={strings.code.campLabel(s.solved, plan.target)}
      >
        <SummitMap camp={s.solved} summit={plan.target} />
        {due > 0 ? <Sticker label={strings.stickers.reviewDue(due)} tilt={-5} delay={800} /> : null}
        <View style={[styles.bottom, styles.right]}>
          <DotNumber value={s.solved} size={72} />
          <Text variant="label">{strings.code.camp(plan.target)}</Text>
        </View>
      </BentoTile>

      <BentoTile
        accessibilityLabel={strings.leetcode.split(s.split.easy, s.split.medium, s.split.hard)}
      >
        <View style={styles.split}>
          {(['easy', 'medium', 'hard'] as const).map((d) => (
            <View key={d} style={styles.splitCol}>
              <Text variant="label" color="onTile2">
                {strings.code.split[d]}
              </Text>
              <DotNumber value={s.split[d]} size={28} color="onTile" />
            </View>
          ))}
        </View>
      </BentoTile>

      <BentoRow>
        <BentoTile tone="dsaTile" rows={2}>
          <Text variant="label" color="onTile2">
            {strings.code.pace}
          </Text>
          <View style={styles.bottom}>
            <DotNumber value={pc.perDay.toFixed(1)} size={38} color="onTile" />
            <Text variant="caption" color="onTile" numberOfLines={2}>
              {status}
            </Text>
          </View>
        </BentoTile>
        <BentoTile
          rows={2}
          onPress={log}
          accessibilityLabel={`${strings.code.log}, ${s.todayDone} ${strings.code.todayOf(pc.todayTarget)}`}
          breathe={s.todayDone < pc.todayTarget}
        >
          <Text variant="label" color="onTile2">
            {strings.code.today}
          </Text>
          <View style={styles.bottom}>
            <DotNumber value={s.todayDone} size={38} color="onTile" />
            <Text variant="caption" color="onTile2">
              {strings.code.todayOf(pc.todayTarget)}
            </Text>
          </View>
        </BentoTile>
        <BentoTile tone="inkTile" rows={2}>
          <Text variant="label" color="onInkTile">
            {strings.code.daysLeft}
          </Text>
          <View style={styles.bottom}>
            <DotNumber value={pc.daysLeft} size={38} color="streak" />
          </View>
        </BentoTile>
      </BentoRow>

      <Button label={strings.code.log} tone="dsaTile" onTone="onTile" onPress={log} />

      {s.burn.actual.length > 1 ? (
        <BentoTile rows={3}>
          <Text variant="label" color="onTile2">
            {strings.code.burnUp}
          </Text>
          <LineChart
            data={s.burn.actual}
            plan={s.burn.plan}
            height={rowsChartHeight}
            accessibilityLabel={strings.code.burnUpLabel(s.solved, Math.round(lastPlan))}
          />
        </BentoTile>
      ) : null}

      <BentoTile rows={2}>
        <View style={styles.streakRow}>
          <View>
            <Text variant="label" color="onTile2">
              {strings.code.streak}
            </Text>
            <View style={styles.inline}>
              <DotNumber value={s.streak} size={44} color="onTile" />
              <Text variant="label" color="onTile">
                {strings.code.streakDays(s.streak)}
              </Text>
            </View>
          </View>
          <Heatmap levels={s.heat} accessibilityLabel={strings.code.heatmapLabel(HEAT_WEEKS)} />
        </View>
      </BentoTile>

      <BentoRow>
        <BentoTile
          tone="sessionTile"
          onPress={() => router.push('/code/revisit')}
          accessibilityLabel={`${strings.code.revisit}, ${strings.code.revisitDue(due)}`}
        >
          <Text variant="label" color="onSession2">
            {strings.code.revisit}
          </Text>
          <Text variant="verb" color="onSession" style={styles.bottom}>
            {strings.code.revisitDue(due)}
          </Text>
        </BentoTile>
        <BentoTile
          onPress={() => router.push('/code/topics')}
          accessibilityLabel={`${strings.code.topics}, ${strings.code.weakTopics(s.weak)}`}
        >
          <Text variant="label" color="onTile2">
            {strings.code.topics}
          </Text>
          <Text variant="verb" color="onTile" style={styles.bottom}>
            {strings.code.weakTopics(s.weak)}
          </Text>
        </BentoTile>
      </BentoRow>
      <BentoRow>
        <BentoTile
          tone="habitTile"
          onPress={() => router.push('/code/sheet')}
          accessibilityLabel={`${strings.code.sheet}, ${strings.sheet.progress(s.sheetDone, sheet.length)}`}
        >
          <Text variant="label" color="onTile2">
            {strings.code.sheet}
          </Text>
          <Text variant="verb" color="onTile" style={styles.bottom}>
            {strings.sheet.progress(s.sheetDone, sheet.length)}
          </Text>
        </BentoTile>
        <BentoTile onPress={() => router.push('/code/prep')} accessibilityLabel={strings.code.prep}>
          <Text variant="label" color="onTile2">
            {strings.code.prep}
          </Text>
          <Text variant="caption" color="onTile" style={styles.bottom} numberOfLines={2}>
            {strings.code.prepNote}
          </Text>
        </BentoTile>
      </BentoRow>

      {settings.leetcodeUser ? (
        <LeetcodeTile
          key={settings.leetcodeUser}
          username={settings.leetcodeUser}
          sync={settings.leetcodeSync}
          solvedBefore={before}
          loggedSolved={s.split.total}
          loggedSlugs={s.slugs}
          lastLogAt={s.lastLogAt}
        />
      ) : null}

      <Text variant="label" color="ink2" style={styles.section} accessibilityRole="header">
        {strings.code.recent}
      </Text>
      {loaded && !logs.length ? (
        <EmptyState note={strings.code.empty} onPress={log} />
      ) : (
        <HairlineList>
          {[
            ...logs
              .slice(0, RECENT)
              .map((l) => (
                <Row
                  key={l.id}
                  title={logTitle(l)}
                  subtitle={logSubtitle(l, today)}
                  trailing={isSolved(l.status) ? undefined : strings.code.statuses[l.status]}
                  onPress={() => router.push({ pathname: '/code/log', params: { id: l.id } })}
                  actions={[
                    { icon: Trash, label: strings.code.delete, onPress: () => onDelete(l) },
                  ]}
                />
              )),
            <Row key="all" title={strings.code.all} onPress={() => router.push('/code/logs')} />,
          ]}
        </HairlineList>
      )}
    </Screen>
  );
}

const rowsChartHeight = 200;

const styles = StyleSheet.create({
  header: { marginBottom: space.xs, marginTop: space.lg },
  bottom: { marginTop: 'auto' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  split: { flexDirection: 'row', justifyContent: 'space-between', flex: 1, alignItems: 'center' },
  splitCol: { gap: 2 },
  streakRow: { flexDirection: 'row', justifyContent: 'space-between', flex: 1 },
  inline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  section: { marginTop: space.md },
});
