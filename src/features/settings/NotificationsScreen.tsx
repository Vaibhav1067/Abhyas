import { strings } from '@/strings';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { NotificationsEditor } from './components/NotificationsEditor';
import { BackHeader } from './components/Section';
import { setSetting, useSettings } from './repo';

/** Settings → reminders. Each change is saved at once. */
export function NotificationsScreen() {
  const { settings } = useSettings();
  return (
    <Screen>
      <BackHeader title={strings.notify.title} />
      <Text color="ink2">{strings.notify.note}</Text>
      <NotificationsEditor
        value={settings.notifications}
        modules={settings.modules}
        onChange={(v) => setSetting('notifications', v)}
      />
    </Screen>
  );
}
