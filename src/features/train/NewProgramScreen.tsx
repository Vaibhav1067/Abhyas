import { router } from 'expo-router';
import { useState } from 'react';

import { presetSplit, splitProblem } from '@/domain/split';
import { attempt } from '@/features/fuel/attempt';
import { BackHeader } from '@/features/settings/components/Section';
import { SplitEditor } from '@/features/settings/components/SplitEditor';
import { strings } from '@/strings';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';

import { createProgram, ensureDayTemplates } from './repo';

/** A second program ("Exam-week minimal"): it becomes active; the old one and its history stay. */
export function NewProgramScreen() {
  const [split, setSplit] = useState(() => presetSplit('fullBody'));
  return (
    <Screen>
      <BackHeader title={strings.splitOverview.newProgramTitle} />
      <SplitEditor value={split} onChange={setSplit} />
      <Button
        label={strings.common.save}
        disabled={!!splitProblem(split)}
        onPress={() => {
          if (attempt(() => (createProgram(split), ensureDayTemplates(), true))) router.back();
        }}
      />
    </Screen>
  );
}
