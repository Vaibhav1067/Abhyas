import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { type Ref, useImperativeHandle, useRef, useState } from 'react';

import { type MealSlot, slotForHour } from '@/domain/fuel';
import { attempt } from '@/features/fuel/attempt';
import { type QuickProtein, QuickProteinForm } from '@/features/fuel/components/QuickProteinForm';
import { type QuickAction, QuickAddTiles } from '@/features/fuel/QuickAddTiles';
import { logQuickFood, logQuickProtein, setEntryDeleted } from '@/features/fuel/repo';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { Sheet, type SheetRef } from '@/ui/Sheet';
import type { DayKey } from '@/utils/dates';

type Props = {
  ref?: Ref<Pick<SheetRef, 'present'>>;
  day: DayKey;
  /** called with what was added and how to take it back */
  onAdded: (message: string, undo: () => void) => void;
};

/** Quick protein from Today: the Fuel tiles, and "+ grams" turns the sheet into its form. */
export function QuickAddSheet({ ref, day, onAdded }: Props) {
  const sheet = useRef<SheetRef>(null);
  const [form, setForm] = useState(false);
  const [slot, setSlot] = useState<MealSlot>('breakfast');
  useImperativeHandle(ref, () => ({
    present: () => {
      setForm(false);
      setSlot(slotForHour(new Date().getHours()));
      sheet.current?.present();
    },
  }));

  function add(what: string, write: () => string) {
    sheet.current?.dismiss();
    const id = attempt(write);
    if (!id) return;
    haptics.pour();
    onAdded(strings.fuel.added(what), () => setEntryDeleted([id], true));
  }

  function onPick(action: QuickAction) {
    if (action === 'protein') return setForm(true);
    if (action === 'search') {
      sheet.current?.dismiss();
      return router.push({ pathname: '/fuel/add', params: { day, slot } });
    }
    add(strings.fuel.quickDone[action], () => logQuickFood(action, day, slot));
  }

  const onProtein = (q: QuickProtein) =>
    add(`${q.proteinG} ${strings.units.g}`, () => logQuickProtein({ day, ...q }));

  return (
    <Sheet ref={sheet} title={form ? strings.fuel.quickSheet : strings.today.quickAdd}>
      {form ? (
        <QuickProteinForm
          initialSlot={slot}
          onSubmit={onProtein}
          textInput={BottomSheetTextInput}
        />
      ) : (
        <QuickAddTiles layout="grid" onPick={onPick} />
      )}
    </Sheet>
  );
}
