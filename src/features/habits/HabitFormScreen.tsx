import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  HABIT_TYPES,
  type HabitInput,
  habitProblem,
  type HabitType,
  MAX_HABIT_NAME,
  MAX_HABIT_TARGET,
} from '@/domain/habits';
import { formatMinutes } from '@/domain/settings';
import { done } from '@/features/fuel/attempt';
import { PermissionHint } from '@/features/reminders/PermissionHint';
import {
  QuietNote,
  TimeStepper,
  ToggleLine,
} from '@/features/settings/components/NotificationsEditor';
import { BackHeader, Section } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { haptics } from '@/services/haptics';
import { ensurePermission } from '@/services/notifications';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, ChipRow, Segmented } from '@/ui/Choice';
import { EmptyState } from '@/ui/EmptyState';
import { Field } from '@/ui/Field';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import {
  HABIT_ICONS,
  HABIT_TONES,
  type HabitIconKey,
  type HabitToneKey,
  iconKey,
  toneKey,
} from './look';
import { type HabitRow, saveHabit, useHabit } from './repo';

const s = strings.habits;
const f = s.form;
const SCHEDULES = ['daily', 'weekdays', 'times_per_week'] as const;
const WEEK = [1, 2, 3, 4, 5, 6, 7];
const DEFAULT_TARGET: Record<HabitType, string> = { yes_no: '', count: '8', duration: '10' };
const DEFAULT_REMINDER = '20:00';

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

function IconPicker({ value, onChange }: { value: string | null; onChange: (k: string) => void }) {
  const { c } = useTheme();
  return (
    <View style={styles.icons} accessibilityRole="radiogroup" accessibilityLabel={f.icon}>
      {(Object.keys(HABIT_ICONS) as HabitIconKey[]).map((k) => {
        const Glyph = HABIT_ICONS[k];
        const on = iconKey(value) === k;
        return (
          <PressableScale
            key={k}
            haptic
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={s.icons[k]}
            onPress={() => onChange(k)}
            style={[styles.icon, { backgroundColor: on ? c.ink : c.tile }]}
          >
            <Glyph size={24} weight="bold" color={on ? c.bg : c.ink} />
          </PressableScale>
        );
      })}
    </View>
  );
}

function TonePicker({ value, onChange }: { value: string | null; onChange: (k: string) => void }) {
  const { c } = useTheme();
  return (
    <View style={styles.icons} accessibilityRole="radiogroup" accessibilityLabel={f.tone}>
      {(Object.keys(HABIT_TONES) as HabitToneKey[]).map((k) => {
        const [fill, on] = HABIT_TONES[k];
        const selected = toneKey(value) === k;
        return (
          <PressableScale
            key={k}
            haptic
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={s.tones[k]}
            onPress={() => onChange(k)}
            style={[
              styles.tone,
              { backgroundColor: c[fill], borderColor: selected ? c.alert : c[fill] },
            ]}
          >
            <Text variant="verb" color={on}>
              {s.tones[k]}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

function Form({ existing }: { existing?: HabitRow }) {
  const { name: theme } = useTheme();
  const { quiet } = useSettings().settings.notifications;
  const [v, setV] = useState<HabitInput>({
    name: existing?.name ?? '',
    icon: iconKey(existing?.icon ?? null),
    tone: toneKey(existing?.tone ?? null),
    type: existing?.type ?? 'yes_no',
    targetCount: null, // typed as text below
    schedule: existing?.schedule ?? { kind: 'daily' },
    reminderTime: existing?.reminderTime ?? null,
    isHabitOfWeek: existing?.isHabitOfWeek ?? false,
  });
  const [target, setTarget] = useState(
    existing?.targetCount != null ? String(existing.targetCount) : '',
  );
  const set = (p: Partial<HabitInput>) => setV((x) => ({ ...x, ...p }));

  const input: HabitInput = {
    ...v,
    targetCount: v.type === 'yes_no' || !target.trim() ? null : Number(target),
  };
  const problem = habitProblem(input);
  const { schedule } = v;

  // a second tap while the screen closes must not save twice
  const saved = useRef(false);
  function setType(type: HabitType) {
    if (type === v.type) return;
    set({ type });
    setTarget(
      type === existing?.type && existing.targetCount != null
        ? String(existing.targetCount)
        : DEFAULT_TARGET[type],
    );
  }

  function setKind(kind: (typeof SCHEDULES)[number]) {
    if (kind === schedule.kind) return;
    set({
      schedule:
        existing?.schedule.kind === kind
          ? existing.schedule
          : kind === 'weekdays'
            ? { kind, days: [1, 2, 3, 4, 5] }
            : kind === 'times_per_week'
              ? { kind, times: 3 }
              : { kind },
    });
  }

  function save() {
    if (problem || saved.current) return;
    if (done(() => saveHabit(input, existing?.id))) {
      saved.current = true;
      haptics.success();
      router.back();
    }
  }

  return (
    <View style={styles.wrap}>
      <Field
        label={f.name}
        placeholder={f.namePlaceholder}
        value={v.name}
        maxLength={MAX_HABIT_NAME}
        onChangeText={(name) => set({ name })}
        error={problem === 'name' && v.name.length > 0 ? f.problems.name : undefined}
      />
      <Section label={f.type}>
        <Segmented
          options={HABIT_TYPES}
          value={v.type}
          onChange={setType}
          labels={f.types}
          accessibilityLabel={f.type}
        />
      </Section>
      {v.type !== 'yes_no' ? (
        <Field
          label={v.type === 'duration' ? f.targetMinutes : f.targetCount}
          value={target}
          onChangeText={setTarget}
          keyboardType="number-pad"
          maxLength={6}
          suffix={v.type === 'duration' ? strings.units.min : undefined}
          error={problem === 'target' ? f.problems.target(MAX_HABIT_TARGET[v.type]) : undefined}
        />
      ) : null}

      <Section label={f.schedule}>
        <Segmented
          options={SCHEDULES}
          value={schedule.kind}
          onChange={setKind}
          labels={f.schedules}
          accessibilityLabel={f.schedule}
        />
        {schedule.kind === 'weekdays' ? (
          <ChipRow>
            {WEEK.map((d) => {
              const on = schedule.days.includes(d);
              return (
                <Chip
                  key={d}
                  label={strings.split.weekdays[d - 1]}
                  selected={on}
                  onPress={() =>
                    set({
                      schedule: {
                        kind: 'weekdays',
                        days: on ? schedule.days.filter((x) => x !== d) : [...schedule.days, d],
                      },
                    })
                  }
                />
              );
            })}
          </ChipRow>
        ) : null}
        {schedule.kind === 'times_per_week' ? (
          <View style={styles.times} accessibilityRole="radiogroup" accessibilityLabel={f.times}>
            {WEEK.map((n) => (
              <Chip
                key={n}
                role="radio"
                label={String(n)}
                accessibilityLabel={s.timesAWeek(n)}
                selected={schedule.times === n}
                onPress={() => set({ schedule: { kind: 'times_per_week', times: n } })}
                style={styles.time}
              />
            ))}
          </View>
        ) : null}
        {problem === 'schedule' ? (
          <Text variant="caption" color="alertText" accessibilityLiveRegion="polite">
            {f.problems.schedule}
          </Text>
        ) : null}
        {existing ? (
          <Text variant="caption" color="ink2">
            {f.regrade}
          </Text>
        ) : null}
      </Section>

      <Section label={f.icon}>
        <IconPicker value={v.icon} onChange={(icon) => set({ icon })} />
      </Section>
      <Section label={f.tone} note={theme === 'night' ? f.toneNight : undefined}>
        <TonePicker value={v.tone} onChange={(tone) => set({ tone })} />
      </Section>

      <ToggleLine
        label={f.week}
        note={f.weekNote}
        value={v.isHabitOfWeek}
        onChange={(isHabitOfWeek) => set({ isHabitOfWeek })}
      />
      <ToggleLine
        label={f.reminder}
        note={f.reminderNote}
        value={v.reminderTime !== null}
        onChange={(on) => {
          set({ reminderTime: on ? (existing?.reminderTime ?? DEFAULT_REMINDER) : null });
          if (on) void ensurePermission();
        }}
      />
      {v.reminderTime !== null ? (
        <>
          <TimeStepper
            label={f.reminderTime}
            value={toMinutes(v.reminderTime)}
            onChange={(min) => set({ reminderTime: formatMinutes(min) })}
          />
          <QuietNote at={toMinutes(v.reminderTime)} quiet={quiet} />
          <PermissionHint />
        </>
      ) : null}

      <Button
        label={strings.common.save}
        tone="habitTile"
        onTone="onTile"
        disabled={!!problem}
        onPress={save}
      />
    </View>
  );
}

/** Create a habit, or edit one (?id=). */
export function HabitFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { habit, loaded } = useHabit(id);
  return (
    <Screen>
      <BackHeader title={id ? f.editTitle : f.newTitle} />
      {!id || habit ? (
        <Form key={id ?? 'new'} existing={habit} />
      ) : loaded ? (
        <EmptyState note={s.gone} onPress={() => router.replace('/plan/habits')} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tone: {
    minHeight: 48,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 3,
    paddingHorizontal: space.md,
    justifyContent: 'center',
  },
  times: { flexDirection: 'row', gap: 6 },
  time: { flex: 1, paddingHorizontal: 0 },
});
