import { router } from 'expo-router';
import { Fragment, type ReactNode, useCallback, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import { type BoardTile, boardRows, type SectionKey, visibleSections } from '@/domain/today';
import { attempt } from '@/features/fuel/attempt';
import { FocusTile } from '@/features/focus/components/FocusTile';
import { useDayScore } from '@/features/insights/useDayScore';
import { useSettings } from '@/features/settings/repo';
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
  otherStreaks,
  ProteinTile,
  RitualsTile,
  StreakTile,
  WaterTile,
} from './components/tiles';
import { useTodayBoard } from './useTodayBoard';
import { useWeather } from './useWeather';

/** Today: the next thing, then the bento board in the user's order, closed up around what is hidden. */
export function TodayScreen() {
  const today = useToday();
  const now = useNow(30_000);
  const { settings } = useSettings();
  const { score } = useDayScore(today);
  const weather = useWeather(settings, now);
  const board = useTodayBoard(today, now, settings);
  const sheet = useRef<Pick<SheetRef, 'present'>>(null);
  const [undo, setUndo] = useState<UndoState>(null);
  const clearUndo = useCallback(() => setUndo(null), []);

  const sections = visibleSections(settings.todayLayout, settings.modules);
  const { rituals, ahead } = board;
  // a section with nothing to say leaves its place to the next one
  const quiet: Partial<Record<SectionKey, boolean>> = {
    rituals: !rituals.total,
    habits: rituals.any && !rituals.open.length,
    ahead: !ahead.exam && !ahead.next.length,
  };
  const grid = boardRows(sections.filter((k) => !quiet[k]));
  const tiles = grid.flat(2);
  const takeBack = (message: string, take: () => void) =>
    setUndo(undoState(message, () => attempt(take)));
  const streaks = tiles.some((tile) => tile.key === 'streak') ? otherStreaks(board.streaks) : '';
  // Mochi floats in the tall water tile; without one it sits at the foot of the board
  const afloat = tiles.some((tile) => tile.key === 'water' && tile.rows === 2);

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
        return <SessionTile session={board.session} />;
      case 'rituals':
        return <RitualsTile rituals={rituals} rows={rows} />;
      case 'water':
        return (
          <WaterTile
            fuel={board.fuel}
            rows={rows}
            mochi={settings.mochiOnToday ? board.mochi : null}
          />
        );
      case 'habits':
        return <HabitsSection open={rituals.open} today={today} onDone={takeBack} />;
      case 'ahead':
        return <AheadSection ahead={ahead} now={now} today={today} />;
      case 'focus':
        return <FocusTile />;
    }
  }

  return (
    <Screen
      bleeds
      overlay={
        <>
          <QuickAddSheet ref={sheet} day={today} onAdded={takeBack} />
          <UndoBar state={undo} onDone={clearUndo} />
        </>
      }
    >
      <Header now={now} weather={weather} score={score} next={board.loaded ? board.next : null} />
      {/* held back for the first reads, so nobody sees "no split yet" flash by */}
      {board.loaded
        ? grid.map((cols) => {
            const id = cols[0][0].key;
            // a full section renders bare, so its label and list sit in the screen's own gap
            if (cols.length === 1) return <Fragment key={id}>{section(cols[0][0])}</Fragment>;
            return (
              <BentoRow key={id}>
                {cols.map((col) => (
                  <BentoCol key={col[0].key}>
                    {col.map((tile) => (
                      <Fragment key={tile.key}>{section(tile)}</Fragment>
                    ))}
                  </BentoCol>
                ))}
              </BentoRow>
            );
          })
        : null}
      {board.loaded && sections.length && !grid.length ? (
        // only sections with nothing to say are on
        <Text color="ink2">{strings.habits.noneDue}</Text>
      ) : null}
      {board.loaded && !sections.length ? (
        <EmptyState note={strings.today.allHidden} onPress={() => router.push('/settings/today')} />
      ) : null}
      {board.loaded && streaks ? (
        <Text variant="label" color="ink2" style={styles.streaks}>
          {streaks}
        </Text>
      ) : null}
      {board.loaded && settings.mochiOnToday && !afloat ? <Mochi pose={board.mochi} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  streaks: { marginTop: space.md, textAlign: 'center' },
});
