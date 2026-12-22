import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { APP_NAME, APP_NAME_DEVANAGARI } from '@/config/app';
import { goalDefaults } from '@/domain/goals';
import type { TimedReminder } from '@/domain/settings';
import { trainingDaysPerWeek } from '@/domain/split';
import { resetEverything } from '@/services/backup';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { font, space } from '@/theme/tokens';
import { BentoCol, BentoRow, BentoTile } from '@/ui/BentoTile';
import { Button } from '@/ui/Button';
import { Chip, ChipRow, Segmented } from '@/ui/Choice';
import { DotNumber } from '@/ui/DotNumber';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { ModulePicker, ToggleLine } from './components/NotificationsEditor';
import { BackHeader, Section } from './components/Section';
import { setSetting, useActiveSplit, useProfile, useSettings } from './repo';
import { useDraft } from './useDraft';

const THEMES = ['paper', 'night', 'system'] as const;
const TIMED: TimedReminder[] = ['morning', 'protein', 'workout', 'dsa', 'weeklyReview'];

function confirmReset(onFail: () => void) {
  const s = strings.settings;
  Alert.alert(s.resetTitle, s.resetBody, [
    { text: strings.common.cancel, style: 'cancel' },
    {
      text: s.reset,
      style: 'destructive',
      onPress: () =>
        Alert.alert(s.resetAgainTitle, s.resetAgainBody, [
          { text: strings.common.cancel, style: 'cancel' },
          // the root guard sees `onboarded` go false and returns to onboarding
          {
            text: s.resetConfirm,
            style: 'destructive',
            onPress: () =>
              resetEverything().catch((e: unknown) => {
                console.warn('[settings] reset failed', e);
                onFail();
              }),
          },
        ]),
    },
  ]);
}

export function SettingsScreen() {
  const { c } = useTheme();
  const { settings } = useSettings();
  const { profile } = useProfile();
  const { split } = useActiveSplit();
  const leetcode = useDraft((name) => setSetting('leetcodeUser', name.trim().slice(0, 40)));
  const [resetFailed, setResetFailed] = useState(false);
  const remindersOn =
    TIMED.filter((k) => settings.notifications[k].on).length +
    Number(settings.notifications.water.on) +
    Number(settings.notifications.deadlines.on);

  const goal = profile?.proteinGoalG ?? goalDefaults.proteinGoalG;
  const name = profile?.name || strings.settings.noName;
  const s = strings.settings;

  return (
    <Screen>
      <BackHeader title={strings.settings.title} />

      <BentoRow>
        <BentoTile
          rows={2}
          tone="proteinTile"
          onPress={() => router.push('/settings/goals')}
          accessibilityLabel={`${s.goalsTile}, ${name}, ${goal} ${strings.units.g}`}
        >
          <Text variant="label" color="onTile2">
            {strings.settings.goalsTile}
          </Text>
          <Text variant="title" color="onTile" numberOfLines={2} style={styles.gap}>
            {name}
          </Text>
          <View style={styles.bottom}>
            <DotNumber value={goal} size={40} color="onTile" />
            <Text variant="label" color="onTile">
              {strings.units.g}
            </Text>
          </View>
        </BentoTile>
        <BentoCol>
          {settings.modules.gym ? (
            <BentoTile
              tone="sessionTile"
              onPress={() => router.push('/settings/split')}
              accessibilityLabel={[
                s.splitTile,
                split?.name ?? s.noSplit,
                split && strings.split.perWeek(trainingDaysPerWeek(split)),
              ]
                .filter(Boolean)
                .join(', ')}
            >
              <Text variant="label" color="onSession2">
                {strings.settings.splitTile}
              </Text>
              <Text variant="verb" color="onSession" numberOfLines={1} style={styles.bottom}>
                {split?.name ?? strings.settings.noSplit}
              </Text>
              {split ? (
                <Text variant="caption" color="onSession2">
                  {strings.split.perWeek(trainingDaysPerWeek(split))}
                </Text>
              ) : null}
            </BentoTile>
          ) : null}
          <BentoTile
            onPress={() => router.push('/settings/notifications')}
            accessibilityLabel={`${s.notifyTile}, ${s.remindersOn(remindersOn)}`}
          >
            <Text variant="label" color="onTile2">
              {strings.settings.notifyTile}
            </Text>
            <View style={styles.bottom}>
              <Text variant="title" color="onTile">
                {strings.settings.remindersOn(remindersOn)}
              </Text>
            </View>
          </BentoTile>
        </BentoCol>
      </BentoRow>
      <BentoRow>
        <BentoCol>
          <BentoTile
            tone="habitTile"
            onPress={() => router.push('/settings/today')}
            accessibilityLabel={`${s.todayTile}, ${s.todayTileNote}`}
          >
            <Text variant="label" color="onTile2">
              {strings.settings.todayTile}
            </Text>
            <Text variant="verb" color="onTile" style={styles.bottom}>
              {strings.settings.todayTileNote}
            </Text>
          </BentoTile>
          <BentoTile
            onPress={() => router.push('/settings/score')}
            accessibilityLabel={`${s.scoreTile}, ${s.scoreTileNote}`}
          >
            <Text variant="label" color="onTile2">
              {strings.settings.scoreTile}
            </Text>
            <Text variant="verb" color="onTile" style={styles.bottom}>
              {strings.settings.scoreTileNote}
            </Text>
          </BentoTile>
        </BentoCol>
        <BentoTile
          rows={2}
          tone="inkTile"
          onPress={() => router.push('/settings/widgets')}
          accessibilityLabel={`${s.widgets.tile}, ${s.widgets.tileNote}`}
        >
          <Text variant="label" color="onInkTile">
            {s.widgets.tile}
          </Text>
          <Text variant="title" color="onInkTile" style={styles.bottom}>
            {s.widgets.tileNote}
          </Text>
        </BentoTile>
      </BentoRow>
      <BentoTile
        tone="dsaTile"
        onPress={() => router.push('/settings/backup')}
        accessibilityLabel={`${s.backupTile}, ${s.backupTileNote}`}
      >
        <Text variant="label" color="onTile2">
          {strings.settings.backupTile}
        </Text>
        <Text variant="title" color="onTile" style={styles.bottom}>
          {strings.settings.backupTileNote}
        </Text>
      </BentoTile>

      <Section label={strings.settings.theme}>
        <Segmented
          options={THEMES}
          value={settings.theme}
          labels={strings.settings.themes}
          onChange={(t) => setSetting('theme', t)}
          accessibilityLabel={strings.settings.theme}
        />
      </Section>

      <Section label={strings.settings.modules} note={strings.onboarding.trackNote}>
        <ModulePicker value={settings.modules} onChange={(m) => setSetting('modules', m)} />
      </Section>

      <Section label={strings.settings.units}>
        <ToggleLine
          label={strings.settings.macros}
          value={settings.macros}
          onChange={(v) => setSetting('macros', v)}
        />
        <Text variant="caption" color="ink2">
          {strings.settings.unitsNote}
        </Text>
      </Section>

      {settings.modules.gym ? (
        <Section label={strings.settings.overload} note={strings.settings.overloadNote}>
          {(['upperKg', 'lowerKg'] as const).map((k) => (
            <View key={k} style={styles.overload}>
              <Text variant="caption" color="ink2">
                {strings.settings.overloadPart[k]}
              </Text>
              <ChipRow>
                {OVERLOAD_STEPS[k].map((kg) => (
                  <Chip
                    key={kg}
                    role="radio"
                    label={`+${kg} ${strings.units.kg}`}
                    selected={settings.overload[k] === kg}
                    onPress={() => setSetting('overload', { ...settings.overload, [k]: kg })}
                  />
                ))}
              </ChipRow>
            </View>
          ))}
        </Section>
      ) : null}

      {settings.modules.dsa ? (
        <View style={styles.field}>
          <Field
            label={strings.settings.leetcode}
            value={leetcode.draft ?? settings.leetcodeUser}
            onChangeText={leetcode.change}
            onEndEditing={leetcode.commit}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={40}
            placeholder={strings.settings.leetcodePlaceholder}
          />
        </View>
      ) : null}

      <Button
        label={strings.settings.reset}
        tone="tile"
        onTone="alertText"
        onPress={() => {
          // a half-typed name must not be saved into the wiped app
          leetcode.commit();
          confirmReset(() => setResetFailed(true));
        }}
        style={styles.reset}
      />
      {resetFailed ? (
        <Text color="alertText" accessibilityLiveRegion="polite">
          {strings.settings.resetFailed}
        </Text>
      ) : null}

      <BentoTile
        tone="inkTile"
        rows={2}
        accessibilityLabel={`${APP_NAME}, ${strings.settings.about}`}
      >
        <Text variant="label" color="onInkTile">
          {strings.settings.about}
        </Text>
        <View style={styles.bottom}>
          <Text style={[styles.devanagari, { color: c.onInkTile }]}>{APP_NAME_DEVANAGARI}</Text>
          <Text variant="caption" color="onInkTile">
            {`${APP_NAME} · ${strings.settings.aboutNote} ${strings.settings.version(Constants.expoConfig?.version ?? '')}`}
          </Text>
        </View>
      </BentoTile>
    </Screen>
  );
}

/** Overload increments to pick from (spec §7.2: "make the increments configurable"). */
const OVERLOAD_STEPS = { upperKg: [1, 1.25, 2.5, 5], lowerKg: [2.5, 5, 10] } as const;

const styles = StyleSheet.create({
  overload: { gap: 6 },
  gap: { marginTop: space.xxs },
  bottom: { marginTop: 'auto' },
  reset: { marginTop: space.lg },
  field: { marginTop: space.md },
  devanagari: { fontFamily: font.devanagari, fontSize: 34, lineHeight: 56 },
});
