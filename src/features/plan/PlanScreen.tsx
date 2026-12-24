import { StyleSheet, View } from 'react-native';

import { PlanCalendar } from '@/features/calendar/PlanCalendar';
import { FocusTile } from '@/features/focus/components/FocusTile';
import { HabitsToday } from '@/features/habits/components/HabitsToday';
import { useSettings } from '@/features/settings/repo';
import { space } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';

/** Plan: the month and the day you pick in it, today's habits, and the focus timer. */
export function PlanScreen() {
  const { settings } = useSettings();
  return (
    <Screen>
      <PlanCalendar />
      {settings.modules.habits ? <HabitsToday /> : null}
      <View style={styles.focus}>
        <FocusTile />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  focus: { marginTop: space.section },
});
