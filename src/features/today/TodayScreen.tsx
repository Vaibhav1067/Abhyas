import { router } from 'expo-router';
import { Fragment, type ReactNode, useCallback, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import { type BoardTile, boardRows, visibleSections } from '@/domain/today';
import { attempt } from '@/features/fuel/attempt';
import { FocusTile } from '@/features/focus/components/FocusTile';
import { useDayScore } from '@/features/insights/useDayScore';
import { useProfile, useSettings } from '@/features/settings/repo';
import { useNow } from '@/features/train/useNow';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoCol, BentoRow } from '@/ui/BentoTile';
import { EmptyState } from '@/ui/EmptyState';
import { Mochi } from '@/ui/Mochi';
import { Screen } from '@/ui/Screen';
import type { SheetRef } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { UndoBar, type UndoState, undoState } from '@/ui/UndoBar';
import { useToday } from '@/utils/useToday';

import { AheadSection } from './components/AheadSection';
import { HabitsSection } from './components/HabitsSection';
import { Header } from './components/Header';
import { QuickAddSheet } from './components/QuickAddSheet';
import { SessionTile } from './components/SessionTile';
import {
  DsaTile,
  ProteinTile,
  RitualsTile,
  StreakTile,
  streakLine,
  WaterTile,
} from './components/tiles';
import { useTodayBoard } from './useTodayBoard';
import { useWeather } from './useWeather';

/** Today: the brief, then the bento board in the user's order, closed up around what is hidden. */
export function TodayScreen() {
  const today = useToday();
  const now = useNow(30_000);
  const { settings } = useSettings();
  const { profile } = useProfile();
  const { score } = useDayScore(today);
  const weather = useWeather(settings, now);
  const board = useTodayBoard(today, now, settings);
  const sheet = useRef<Pick<SheetRef, 'present'>>(null);
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  const sections = visibleSections(settings.todayLayout, settings.modules);
  // no habits due: an empty dot grid says nothing, so its neighbour takes the row
  const shown = sections.filter((k) => k !== 'rituals' || board.rituals.total > 0);

  function section({ key, rows }: BoardTile): ReactNode {
    switch (key) {
      case 'protein':
        return (
          <ProteinTile
            fuel={board.fuel}
            today={today}
            rows={rows}
            onQuickAdd={() => sheet.current?.present()}
          />
        );
      case 'dsa':
        return <DsaTile dsa={board.dsa} rows={rows} />;
      case 'streak':
        return <StreakTile streaks={board.streaks} rows={rows} />;
      case 'session':
        return <SessionTile session={board.session} overload={settings.overload} />;
      case 'rituals':
        return <RitualsTile rituals={board.rituals} rows={rows} />;
      case 'water':
        return <WaterTile fuel={board.fuel} rows={rows} />;
      case 'habits':
        return (
          <HabitsSection rituals={board.rituals} today={today} freezes={settings.habitFreezes} />
        );
      case 'ahead':
        return <AheadSection ahead={board.ahead} now={now} today={today} />;
      case 'focus':
        return <FocusTile />;
    }
  }

  return (
    <Screen
      overlay={
        <>
          <QuickAddSheet
            ref={sheet}
            day={today}
            onAdded={(message, take) => setUndo(undoState(message, () => attempt(take)))}
          />
          <UndoBar state={undo} onDone={clearUndo} />
        </>
      }
    >
      <Header
        today={today}
        now={now}
        name={profile?.name ?? null}
        weather={weather}
        score={score}
        dayNumber={board.loaded ? board.dayNumber : null}
        brief={board.loaded ? board.brief : ''}
      />
      {/* held back for the first reads, so nobody sees "no split yet" flash by */}
      {board.loaded
        ? boardRows(shown).map((cols) => {
            const id = cols[0][0].key;
            // a full section renders bare, so its label and list sit in the screen's own gap
            if (cols.length === 1) return <Fragment key={id}>{section(cols[0][0])}</Fragment>;
            return (
              <BentoRow key={id}>
                {cols.map((tiles) => (
                  <BentoCol key={tiles[0].key}>
                    {tiles.map((tile) => (
                      <Fragment key={tile.key}>{section(tile)}</Fragment>
                    ))}
                  </BentoCol>
                ))}
              </BentoRow>
            );
          })
        : null}
      {board.loaded && sections.length && !shown.length ? (
        // only the rituals tile is on, and nothing is due
        <Text color="ink2">{strings.habits.noneDue}</Text>
      ) : null}
      {board.loaded && !sections.length ? (
        <EmptyState note={strings.today.allHidden} onPress={() => router.push('/settings/today')} />
      ) : null}
      {board.loaded && shown.includes('streak') ? (
        <Text variant="label" color="ink2" style={styles.streaks}>
          {streakLine(board.streaks)}
        </Text>
      ) : null}
      {board.loaded && settings.mochiOnToday ? <Mochi pose={board.mochi} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  streaks: { marginTop: space.md, textAlign: 'center' },
});
