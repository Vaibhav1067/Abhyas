import { useCallback, useMemo, useState } from 'react';

import { monthCount, monthMarks, monthOf, openingDay } from '@/domain/calendar';
import type { DayKey } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { Agenda } from './components/Agenda';
import { Calendar, MonthHeader } from './components/Calendar';
import { useCalendar } from './repo';
import { useTurn } from './useTurn';

const NO_MARKS: ReturnType<typeof monthMarks> = new Map();

/** The hero of Plan: a month to turn, and the day you pick in it. */
export function PlanCalendar() {
  const today = useToday();
  const [width, setWidth] = useState(0);
  const turn = useTurn(monthOf(today), width);
  const { month, go } = turn;
  const data = useCalendar(month, today);
  /** the last day tapped; another month opens on a day of its own */
  const [picked, setPicked] = useState<DayKey | null>(null);

  const marks = useMemo(() => (data ? monthMarks(data, month) : NO_MARKS), [data, month]);
  const day = picked && monthOf(picked) === month ? picked : openingDay(marks, month, today);
  const select = useCallback(
    (d: DayKey) => {
      setPicked(d);
      go(monthOf(d));
    },
    [go],
  );

  return (
    <>
      <MonthHeader
        count={data ? monthCount(marks, month, data) : { kind: 'full', n: 0 }}
        turn={turn}
        today={today}
      />
      <Calendar
        data={data}
        today={today}
        selected={day}
        onSelect={select}
        turn={turn}
        width={width}
        onWidth={setWidth}
      />
      {data ? <Agenda data={data} day={day} /> : null}
    </>
  );
}
