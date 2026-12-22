import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { type FocusLink, focusView, focusWeek, nextPhase } from '@/domain/focus';
import { logTitle } from '@/features/code/format';
import { useProblems } from '@/features/code/repo';
import { attempt } from '@/features/fuel/attempt';
import { BackHeader, Section } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { useTasks } from '@/features/tasks/repo';
import { useNow } from '@/features/train/useNow';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Choice';
import { DotNumber } from '@/ui/DotNumber';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Screen } from '@/ui/Screen';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { addDays, weekStart } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { ConfigForm } from './components/ConfigForm';
import { FocusHero } from './components/FocusHero';
import { LinkPicker } from './components/LinkPicker';
import { useFocusMinutes } from './repo';
import { finishTimer, linkTimer, nextTimer, pauseTimer, resumeTimer, startTimer } from './timer';

const f = strings.focus;

/** The focus timer: the pour, its controls, what you're working on, and today's and the week's minutes. */
export function FocusScreen() {
  const { settings, loaded } = useSettings();
  const { focusTimer: timer, focusConfig: config, modules } = settings;
  // ticks while paused too, so the first frame after resuming is not computed from an old clock
  const now = useNow(250, timer !== null);
  const view = timer && focusView(timer, now);

  const today = useToday();
  const monday = weekStart(today);
  const { byDay } = useFocusMinutes(monday, addDays(monday, 6));

  const { tasks } = useTasks();
  const problems = useProblems();
  const kinds: FocusLink['kind'][] = [
    ...(modules.deadlines ? (['task'] as const) : []),
    ...(modules.dsa ? (['problem'] as const) : []),
  ];
  /** picked before starting; the running timer carries its own */
  const [draft, setDraft] = useState<FocusLink | null>(null);
  const link = timer ? timer.link : draft;
  const linked = link?.kind === 'problem' ? problems.find((p) => p.id === link.id) : undefined;
  const linkTitle = linked
    ? logTitle(linked)
    : link?.kind === 'task'
      ? tasks.find((t) => t.id === link.id)?.title
      : undefined;

  const linkSheet = useRef<SheetRef>(null);
  const configSheet = useRef<SheetRef>(null);

  function pick(next: FocusLink | null) {
    linkSheet.current?.dismiss();
    setDraft(next);
    if (timer) attempt(() => linkTimer(next));
  }

  const run = (action: () => void) => () => void attempt(action);
  const main = !timer
    ? { label: f.start, onPress: run(() => startTimer(draft)) }
    : view?.status === 'done'
      ? { label: f.next[nextPhase(timer, config, now, '').phase], onPress: run(nextTimer) }
      : view?.status === 'paused'
        ? { label: f.resume, onPress: run(resumeTimer) }
        : { label: f.pause, onPress: run(pauseTimer) };

  return (
    <Screen
      overlay={
        <>
          <Sheet ref={linkSheet} title={f.linkSheet}>
            <LinkPicker kinds={kinds} link={link} tasks={tasks} problems={problems} onPick={pick} />
          </Sheet>
          <Sheet ref={configSheet} title={f.settingsSheet}>
            <ConfigForm initial={config} />
          </Sheet>
        </>
      }
    >
      <BackHeader title={f.title} />
      <FocusHero timer={timer} view={view} config={config} />
      <Button {...main} disabled={!loaded} />
      {timer ? (
        <View style={styles.chips}>
          {view?.status !== 'done' ? (
            <Chip
              role="button"
              label={f.skip[timer.phase]}
              selected={false}
              onPress={run(nextTimer)}
              style={styles.chip}
            />
          ) : null}
          <Chip
            role="button"
            label={f.finish}
            selected={false}
            onPress={run(finishTimer)}
            style={styles.chip}
          />
        </View>
      ) : null}

      {kinds.length ? (
        <Section label={f.link}>
          <Row
            title={linkTitle ?? f.linkNone}
            subtitle={linkTitle ? undefined : f.linkPick}
            onPress={() => linkSheet.current?.present()}
          />
        </Section>
      ) : null}

      <BentoRow>
        {(
          [
            [f.today, byDay.get(today) ?? 0],
            [f.week, focusWeek(byDay, today).total],
          ] as const
        ).map(([label, minutes]) => (
          <BentoTile key={label} rows={2} accessibilityLabel={`${label}, ${f.minutes(minutes)}`}>
            <Text variant="label" color="onTile2">
              {label}
            </Text>
            <View style={styles.bottom}>
              <DotNumber value={minutes} size={44} color="onTile" />
              <Text variant="label" color="onTile2">
                {f.min}
              </Text>
            </View>
          </BentoTile>
        ))}
      </BentoRow>

      <HairlineList>
        <Row title={f.log} onPress={() => router.push('/plan/focus-log')} />
        <Row title={f.settings} onPress={() => configSheet.current?.present()} />
      </HairlineList>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: space.xs },
  chip: { flex: 1 },
  bottom: { marginTop: 'auto' },
});
