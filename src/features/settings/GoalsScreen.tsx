import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  GOAL_FIELDS,
  type GoalsForm,
  type GoalsFormInput,
  goalsFormLenient,
  goalsFormSchema,
  goalsFormValues,
  profileFromForm,
} from '@/domain/goals';
import { MAX_HABIT_FREEZES, settingDefaults } from '@/domain/settings';
import { strings } from '@/strings';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Stepper } from '@/ui/Stepper';

import { BodyProteinFields, DsaFields, NameField } from './components/GoalFields';
import { BackHeader, Section } from './components/Section';
import { saveProfile, setSetting, useProfile, useSettings } from './repo';

function GoalsFormView({
  initial,
  showProtein,
  showDsa,
  showHabits,
  initialFreezes,
}: {
  initial: GoalsFormInput;
  showProtein: boolean;
  showDsa: boolean;
  showHabits: boolean;
  initialFreezes: number;
}) {
  const form = useForm<GoalsFormInput, unknown, GoalsForm>({
    resolver: zodResolver(goalsFormSchema),
    defaultValues: initial,
    mode: 'onTouched',
  });
  const [freezes, setFreezes] = useState(initialFreezes);
  async function save() {
    const shown = [
      ...GOAL_FIELDS.profile,
      ...(showProtein ? GOAL_FIELDS.protein : []),
      ...(showDsa ? GOAL_FIELDS.dsa : []),
    ];
    if (!(await form.trigger(shown))) return;
    // hidden modules' fields can't be fixed here: an invalid stored value falls back to a default
    const v = goalsFormLenient(form.getValues(), goalsFormValues(undefined, settingDefaults));
    // goals first: saveProfile also re-snapshots today's targets
    saveProfile(profileFromForm(v));
    setSetting('proteinFactor', v.proteinFactor);
    setSetting('dsaSolvedBefore', v.dsaSolvedBefore);
    setSetting('habitFreezes', freezes);
    router.back();
  }
  return (
    <>
      <Section label={strings.settings.profile}>
        <NameField form={form} />
      </Section>
      {showProtein ? <BodyProteinFields form={form} /> : null}
      {showDsa ? <DsaFields form={form} /> : null}
      {showHabits ? (
        <Section label={strings.habits.freezes} note={strings.habits.freezeNote(freezes)}>
          <Stepper
            value={freezes}
            onChange={setFreezes}
            min={0}
            max={MAX_HABIT_FREEZES}
            accessibilityLabel={strings.habits.freezes}
          />
        </Section>
      ) : null}
      <Button label={strings.common.save} onPress={save} />
    </>
  );
}

/** Settings → profile & goals. Saving rewrites today's goal snapshot, never a past day's. */
export function GoalsScreen() {
  const { settings, loaded } = useSettings();
  const { profile, loaded: profileLoaded } = useProfile();
  return (
    <Screen>
      <BackHeader title={strings.settings.goals} />
      {loaded && profileLoaded ? (
        <GoalsFormView
          initial={goalsFormValues(profile, settings)}
          showProtein={settings.modules.protein}
          showDsa={settings.modules.dsa}
          showHabits={settings.modules.habits}
          initialFreezes={settings.habitFreezes}
        />
      ) : null}
    </Screen>
  );
}
