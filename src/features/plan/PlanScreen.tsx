import { StyleSheet, View } from 'react-native';

import { FocusTile } from '@/features/focus/components/FocusTile';
import { HabitsToday } from '@/features/habits/components/HabitsToday';
import { useSettings } from '@/features/settings/repo';
import { TasksToday } from '@/features/tasks/components/TasksToday';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Headline } from '@/ui/Text';

/** Plan: what's due and counting down, today's rituals, and the focus timer. */
export function PlanScreen() {
  const { settings } = useSettings();
  return (
    <Screen>
      <View style={styles.header}>
        <Headline>{strings.plan.title}</Headline>
      </View>
      {settings.modules.deadlines ? <TasksToday /> : null}
      {settings.modules.habits ? <HabitsToday /> : null}
      <FocusTile />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: space.xs, marginTop: space.lg },
});
