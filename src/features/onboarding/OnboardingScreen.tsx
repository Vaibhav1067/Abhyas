import { zodResolver } from '@hookform/resolvers/zod';
import { CaretLeft } from 'phosphor-react-native';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { BackHandler, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import {
  GOAL_FIELDS,
  type GoalsForm,
  type GoalsFormInput,
  goalsFormLenient,
  goalsFormSchema,
  goalsFormValues,
  profileFromForm,
} from '@/domain/goals';
import { anyReminderOn } from '@/domain/reminders';
import { type Modules, settingDefaults } from '@/domain/settings';
import { defaultPlates, presetSplit, type Split, splitProblem } from '@/domain/split';
import { BodyProteinFields, DsaFields, NameField } from '@/features/settings/components/GoalFields';
import {
  ModulePicker,
  NotificationsEditor,
  TimeStepper,
} from '@/features/settings/components/NotificationsEditor';
import { Section } from '@/features/settings/components/Section';
import { SplitEditor } from '@/features/settings/components/SplitEditor';
import { completeOnboarding } from '@/features/settings/repo';
import { ensurePermission } from '@/services/notifications';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Headline, Text } from '@/ui/Text';

type Step = 'welcome' | 'body' | 'gym' | 'dsa' | 'notify';

/** Steps for the chosen modules: a hidden module's step is skipped. */
const stepsFor = (m: Modules): Step[] => [
  'welcome',
  ...(m.protein ? (['body'] as const) : []),
  ...(m.gym ? (['gym'] as const) : []),
  ...(m.dsa ? (['dsa'] as const) : []),
  'notify',
];

const FIELDS: Partial<Record<Step, readonly (keyof GoalsFormInput)[]>> = {
  welcome: GOAL_FIELDS.profile,
  body: GOAL_FIELDS.protein,
  dsa: GOAL_FIELDS.dsa,
};

const DEFAULT_FORM = goalsFormValues(undefined, {
  proteinFactor: settingDefaults.proteinFactor,
  dsaSolvedBefore: settingDefaults.dsaSolvedBefore,
});

/** First run, at most five short steps, skippable from any of them. Saved in one go at the end. */
export function OnboardingScreen() {
  const { c } = useTheme();
  const form = useForm<GoalsFormInput, unknown, GoalsForm>({
    resolver: zodResolver(goalsFormSchema),
    defaultValues: DEFAULT_FORM,
    mode: 'onTouched',
  });
  const [modules, setModules] = useState<Modules>(settingDefaults.modules);
  const [split, setSplit] = useState<Split | null>(null);
  const [notifications, setNotifications] = useState(settingDefaults.notifications);
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const steps = stepsFor(modules);
  const step = steps[index];
  // the gym step starts on PPL; it is saved once the user moves past it
  const shownSplit = split ?? presetSplit('ppl');

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index === 0) return false;
      setIndex(index - 1);
      return true;
    });
    return () => sub.remove();
  }, [index]);

  function save(values: GoalsForm) {
    setFailed(false);
    try {
      completeOnboarding({
        profile: profileFromForm(values),
        settings: {
          modules,
          notifications,
          proteinFactor: values.proteinFactor,
          dsaSolvedBefore: values.dsaSolvedBefore,
        },
        // a split is saved only if the user edited it or got past the gym step (Skip before it saves none)
        split: modules.gym && split && !splitProblem(split) ? split : null,
        plates: modules.gym ? defaultPlates() : null,
      });
      // most reminders start switched on, so ask while the choice is fresh
      if (anyReminderOn(notifications, modules)) void ensurePermission();
    } catch (e) {
      console.warn('[onboarding] save failed', e);
      setFailed(true);
    }
    // on success the root layout's guard sees `onboarded` flip and shows Today
  }

  async function next() {
    const fields = FIELDS[step];
    if (fields && !(await form.trigger(fields))) return;
    if (step === 'gym') {
      if (splitProblem(shownSplit)) return;
      setSplit(shownSplit);
    }
    if (index < steps.length - 1) setIndex(index + 1);
    // every shown step was validated on Next; fields of modules switched off fall back to defaults
    else save(goalsFormLenient(form.getValues(), DEFAULT_FORM));
  }

  /** Skip: keep each field that is valid so far, defaults for the rest. */
  const skip = () => save(goalsFormLenient(form.getValues(), DEFAULT_FORM));

  const last = index === steps.length - 1;
  return (
    <Screen>
      <View style={styles.top}>
        {index > 0 ? (
          <PressableScale
            hitSlop={12}
            accessibilityLabel={strings.a11y.back}
            onPress={() => setIndex(index - 1)}
          >
            <CaretLeft size={24} weight="bold" color={c.ink} />
          </PressableScale>
        ) : (
          <View />
        )}
        <Text variant="label" color="ink2">
          {strings.onboarding.step(index + 1, steps.length)}
        </Text>
        <PressableScale hitSlop={12} accessibilityLabel={strings.common.skip} onPress={skip}>
          <Text variant="verb" color="ink2">
            {strings.common.skip}
          </Text>
        </PressableScale>
      </View>

      <Animated.View key={step} entering={FadeIn.duration(220)} style={styles.body}>
        {step === 'welcome' ? (
          <>
            <Headline>{strings.onboarding.welcome}</Headline>
            <Text color="ink2">{strings.onboarding.welcomeNote}</Text>
            <NameField form={form} />
            <Section label={strings.onboarding.track} note={strings.onboarding.trackNote}>
              <ModulePicker value={modules} onChange={setModules} />
            </Section>
          </>
        ) : null}
        {step === 'body' ? (
          <>
            <Headline>{strings.onboarding.body}</Headline>
            <BodyProteinFields form={form} />
          </>
        ) : null}
        {step === 'gym' ? (
          <>
            <Headline>{strings.onboarding.gym}</Headline>
            <SplitEditor value={shownSplit} onChange={setSplit} />
            <Section label={strings.split.workoutTime}>
              <TimeStepper
                label={strings.split.workoutTime}
                value={notifications.workout.at}
                onChange={(at) =>
                  setNotifications({ ...notifications, workout: { ...notifications.workout, at } })
                }
              />
            </Section>
          </>
        ) : null}
        {step === 'dsa' ? (
          <>
            <Headline>{strings.onboarding.dsa}</Headline>
            <Text color="ink2">{strings.onboarding.dsaNote}</Text>
            <DsaFields form={form} />
          </>
        ) : null}
        {step === 'notify' ? (
          <>
            <Headline>{strings.onboarding.notify}</Headline>
            <Text color="ink2">{strings.notify.note}</Text>
            <NotificationsEditor
              value={notifications}
              onChange={setNotifications}
              modules={modules}
            />
          </>
        ) : null}
      </Animated.View>

      {failed ? (
        <Text color="alertText" accessibilityLiveRegion="polite">
          {strings.onboarding.saveFailed}
        </Text>
      ) : null}
      <Button
        label={last ? strings.onboarding.finish : strings.common.next}
        tone={last ? 'cta' : 'ink'}
        onTone={last ? 'onCta' : 'bg'}
        onPress={next}
        style={styles.next}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
  },
  body: { gap: space.sm },
  next: { marginTop: space.lg },
});
