import { StyleSheet, View } from 'react-native';

import { anyReminderOn, inQuiet } from '@/domain/reminders';
import {
  formatMinutes,
  MODULES,
  type Modules,
  type NotificationPrefs,
  type TimedReminder,
} from '@/domain/settings';
import { PermissionHint } from '@/features/reminders/PermissionHint';
import { ensurePermission } from '@/services/notifications';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Chip, ChipRow, Toggle } from '@/ui/Choice';
import { Stepper } from '@/ui/Stepper';
import { Text } from '@/ui/Text';

import { Section } from './Section';

const LAST_SLOT = 23 * 60 + 45;

/** A time of day in 15-minute steps, shown as "08:00". */
export function TimeStepper({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (min: number) => void;
  label: string;
}) {
  return (
    <Stepper
      value={value}
      onChange={onChange}
      step={15}
      min={0}
      max={LAST_SLOT}
      format={formatMinutes}
      accessibilityLabel={label}
    />
  );
}

export function ToggleLine({
  label,
  note,
  value,
  onChange,
}: {
  label: string;
  note?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.line}>
      <View style={styles.flex}>
        <Text variant="verb">{label}</Text>
        {note ? (
          <Text variant="caption" color="ink2">
            {note}
          </Text>
        ) : null}
      </View>
      <Toggle value={value} onChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

const TIMED: { key: TimedReminder; note?: string }[] = [
  { key: 'morning' },
  { key: 'protein', note: strings.notify.proteinNote },
  { key: 'workout', note: strings.notify.workoutNote },
  { key: 'dsa', note: strings.notify.dsaNote },
  { key: 'weeklyReview', note: strings.notify.weeklyReviewNote },
];

/** Shown beside a time the user picked inside quiet hours. */
export function QuietNote({ at, quiet }: { at: number; quiet: NotificationPrefs['quiet'] }) {
  return inQuiet(at, quiet) ? (
    <Text variant="caption" color="ink2">
      {strings.notify.inQuiet}
    </Text>
  ) : null;
}

/** Which reminders are on and when. Turning one on asks for the notification permission. */
export function NotificationsEditor({
  value,
  onChange,
  modules,
}: {
  value: NotificationPrefs;
  onChange: (v: NotificationPrefs) => void;
  /** reminders for hidden modules are not offered */
  modules: Modules;
}) {
  const hidden: Partial<Record<TimedReminder, boolean>> = {
    protein: !modules.protein,
    workout: !modules.gym,
    dsa: !modules.dsa,
  };
  const timed = TIMED.filter((t) => !hidden[t.key]);
  function toggle(on: boolean, next: NotificationPrefs) {
    onChange(next);
    if (on) void ensurePermission();
  }
  return (
    <View style={styles.wrap}>
      {anyReminderOn(value, modules) ? <PermissionHint /> : null}
      {timed.map(({ key, note }) => (
        <View key={key} style={styles.block}>
          <ToggleLine
            label={strings.notify[key]}
            note={note}
            value={value[key].on}
            onChange={(on) => toggle(on, { ...value, [key]: { ...value[key], on } })}
          />
          {value[key].on ? (
            <>
              <TimeStepper
                label={`${strings.notify[key]} ${strings.notify.at}`}
                value={value[key].at}
                onChange={(at) => onChange({ ...value, [key]: { ...value[key], at } })}
              />
              <QuietNote at={value[key].at} quiet={value.quiet} />
            </>
          ) : null}
        </View>
      ))}

      {modules.protein ? (
        <View style={styles.block}>
          <ToggleLine
            label={strings.notify.water}
            value={value.water.on}
            onChange={(on) => toggle(on, { ...value, water: { ...value.water, on } })}
          />
          {value.water.on ? (
            <Stepper
              value={value.water.everyHours}
              onChange={(everyHours) =>
                onChange({ ...value, water: { ...value.water, everyHours } })
              }
              min={1}
              max={6}
              unit={strings.units.h}
              accessibilityLabel={strings.notify.waterEvery}
            />
          ) : null}
        </View>
      ) : null}

      {modules.deadlines ? (
        <View style={styles.block}>
          <ToggleLine
            label={strings.notify.deadlines}
            note={strings.notify.deadlinesNote}
            value={value.deadlines.on}
            onChange={(on) => toggle(on, { ...value, deadlines: { on } })}
          />
          {value.deadlines.on ? <QuietNote at={value.morning.at} quiet={value.quiet} /> : null}
        </View>
      ) : null}

      <Section label={strings.notify.quiet}>
        <Text variant="caption" color="ink2">
          {strings.notify.quietFrom}
        </Text>
        <TimeStepper
          label={`${strings.notify.quiet} ${strings.notify.quietFrom}`}
          value={value.quiet.from}
          onChange={(from) => onChange({ ...value, quiet: { ...value.quiet, from } })}
        />
        <Text variant="caption" color="ink2">
          {strings.notify.quietTo}
        </Text>
        <TimeStepper
          label={`${strings.notify.quiet} ${strings.notify.quietTo}`}
          value={value.quiet.to}
          onChange={(to) => onChange({ ...value, quiet: { ...value.quiet, to } })}
        />
      </Section>
    </View>
  );
}

/** Multi-select of the modules to track. At least one stays on. */
export function ModulePicker({
  value,
  onChange,
}: {
  value: Modules;
  onChange: (m: Modules) => void;
}) {
  const onCount = MODULES.filter((m) => value[m]).length;
  return (
    <ChipRow>
      {MODULES.map((m) => (
        <Chip
          key={m}
          label={strings.modules[m]}
          selected={value[m]}
          onPress={() => {
            if (value[m] && onCount === 1) return;
            onChange({ ...value, [m]: !value[m] });
          }}
        />
      ))}
    </ChipRow>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  block: { gap: space.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  flex: { flex: 1 },
});
