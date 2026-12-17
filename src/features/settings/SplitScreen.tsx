import { router } from 'expo-router';
import { useState } from 'react';

import { defaultPlates, presetSplit, type Split, splitProblem } from '@/domain/split';
import { strings } from '@/strings';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';

import { BackHeader } from './components/Section';
import { PlatesPicker, SplitEditor } from './components/SplitEditor';
import { savePlates, saveSplit, useActiveSplit } from './repo';

function SplitForm({
  initial,
  initialPlates,
}: {
  initial: Split;
  initialPlates: { kg: number; count: number }[];
}) {
  const [split, setSplit] = useState(initial);
  const [plates, setPlates] = useState(initialPlates);
  const invalid = !!splitProblem(split);
  return (
    <>
      <SplitEditor value={split} onChange={setSplit} />
      <PlatesPicker value={plates} onChange={setPlates} />
      <Button
        label={strings.common.save}
        disabled={invalid}
        onPress={() => {
          saveSplit(split);
          savePlates(plates);
          router.back();
        }}
      />
    </>
  );
}

/** Settings → My split: edits the active program in place. */
export function SplitScreen() {
  const { split, plates, loaded } = useActiveSplit();
  return (
    <Screen>
      <BackHeader title={strings.split.title} />
      {loaded ? (
        <SplitForm
          initial={split ?? presetSplit('ppl')}
          initialPlates={plates.length ? plates : defaultPlates()}
        />
      ) : null}
    </Screen>
  );
}
