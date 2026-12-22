import { router } from 'expo-router';
import { ArrowDown, ArrowUp } from 'phosphor-react-native';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { estimateMinutes, lowGroup, MUSCLE_GROUPS, weeklySets } from '@/domain/templates';
import { attempt } from '@/features/fuel/attempt';
import { BackHeader, Section } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { Chip, ChipRow } from '@/ui/Choice';
import { EmptyState } from '@/ui/EmptyState';
import { Row, Separator } from '@/ui/HairlineList';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import {
  activateProgram,
  ensureDayTemplates,
  moveProgramDay,
  setDeload,
  useActivePlan,
  usePrograms,
} from './repo';

const DELOAD = [4, 5, 6, 8] as const;
const o = strings.splitOverview;

/** My split: programs, the days in order (tap to edit exercises), weekly sets per muscle, deload. */
export function SplitOverviewScreen() {
  const { c } = useTheme();
  const { program, days, rotationIndex, loaded } = useActivePlan();
  const programs = usePrograms();
  useEffect(() => {
    attempt(ensureDayTemplates);
  }, [days.length]);

  const fixed = program?.mode === 'fixed_weekdays';
  const ordered = fixed ? [...days].sort((a, b) => (a.weekday ?? 0) - (b.weekday ?? 0)) : days;
  const sets = weeklySets(
    days
      .filter((d) => d.kind !== 'rest')
      .map((d) => ({
        items: d.items.map((i) => ({ sets: i.targetSets, primaryMuscle: i.primaryMuscle })),
      })),
    fixed ? null : days.length,
  );
  const low = lowGroup(sets);

  return (
    <Screen>
      <BackHeader title={o.title} />
      <Section label={o.programs}>
        <ChipRow>
          {programs.map((p) => (
            <Chip
              key={p.id}
              role="radio"
              label={p.name}
              selected={p.isActive}
              onPress={() => !p.isActive && attempt(() => activateProgram(p.id))}
            />
          ))}
          <Chip
            role="button"
            label={o.newProgram}
            selected={false}
            onPress={() => router.push('/train/program')}
          />
        </ChipRow>
      </Section>

      {loaded && !program ? (
        <EmptyState
          note={strings.train.noSplitNote}
          onPress={() => router.push('/settings/split')}
        />
      ) : null}

      {program ? (
        <>
          <Section label={o.days}>
            {ordered.map((d, i) => {
              const label = fixed
                ? strings.split.weekdays[(d.weekday ?? 1) - 1]
                : i === rotationIndex
                  ? o.rotationNext
                  : strings.split.dayN(i + 1);
              const rest = d.kind === 'rest';
              const minutes = estimateMinutes(
                d.items.map((x) => ({ sets: x.targetSets, restSec: x.restSec })),
              );
              return (
                <View key={d.id} style={rest && styles.dim}>
                  <Row
                    title={d.name}
                    subtitle={
                      rest ? label : `${label} · ${strings.train.meta(d.items.length, minutes)}`
                    }
                    onPress={
                      rest
                        ? undefined
                        : () => router.push({ pathname: '/train/day', params: { id: d.id } })
                    }
                    trailing={
                      <View style={styles.moves}>
                        {([-1, 1] as const).map((dir) => (
                          <PressableScale
                            key={dir}
                            disabled={i + dir < 0 || i + dir >= ordered.length}
                            accessibilityLabel={(dir < 0 ? o.moveUp : o.moveDown)(d.name)}
                            onPress={() => attempt(() => moveProgramDay(d.id, dir))}
                            style={[
                              styles.icon,
                              (i + dir < 0 || i + dir >= ordered.length) && styles.off,
                            ]}
                          >
                            {dir < 0 ? (
                              <ArrowUp size={18} weight="bold" color={c.ink2} />
                            ) : (
                              <ArrowDown size={18} weight="bold" color={c.ink2} />
                            )}
                          </PressableScale>
                        ))}
                      </View>
                    }
                  />
                  <Separator />
                </View>
              );
            })}
            <Button
              label={o.editDays}
              tone="tile"
              onTone="ink"
              onPress={() => router.push('/settings/split')}
            />
          </Section>

          <Section label={o.weeklySets}>
            <BentoTile
              tone="sessionTile"
              rows={2}
              accessibilityLabel={[
                o.weeklySets,
                ...MUSCLE_GROUPS.map((g) => `${strings.groups[g]} ${o.sets(sets[g])}`),
                low ? o.low(strings.groups[low]) : o.balanced,
              ].join(', ')}
            >
              <View style={styles.groups}>
                {MUSCLE_GROUPS.map((g) => (
                  <View key={g} style={styles.group}>
                    <Text variant="label" color="onSession2">
                      {strings.groups[g]}
                    </Text>
                    <Text variant="verb" color="onSession" tabular>
                      {o.sets(sets[g])}
                    </Text>
                  </View>
                ))}
              </View>
              <Text variant="caption" color="onSession" style={styles.bottom}>
                {low ? o.low(strings.groups[low]) : o.balanced}
              </Text>
            </BentoTile>
          </Section>

          <Section label={o.deload} note={o.deloadNote}>
            <ChipRow>
              <Chip
                role="radio"
                label={o.deloadOff}
                selected={program.deloadEveryWeeks === null}
                onPress={() => attempt(() => setDeload(program.id, null))}
              />
              {DELOAD.map((n) => (
                <Chip
                  key={n}
                  role="radio"
                  label={o.deloadEvery(n)}
                  selected={program.deloadEveryWeeks === n}
                  onPress={() => attempt(() => setDeload(program.id, n))}
                />
              ))}
            </ChipRow>
          </Section>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  dim: { opacity: 0.45 },
  moves: { flexDirection: 'row' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
  groups: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.xs },
  group: { width: '33%' },
  bottom: { marginTop: 'auto' },
});
