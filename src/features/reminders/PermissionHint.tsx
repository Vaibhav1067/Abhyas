import { useEffect, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';

import {
  ensurePermission,
  getPermission,
  onNotificationsChanged,
  type Permission,
} from '@/services/notifications';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

const s = strings.notify;

/** Beside reminders that are on: says they can't show up yet, and how to allow them. */
export function PermissionHint() {
  const [permission, setPermission] = useState<Permission>('granted');
  useEffect(() => {
    let live = true;
    const check = () =>
      getPermission().then(
        (p) => live && setPermission(p),
        () => {},
      );
    void check();
    const off = onNotificationsChanged(check);
    // back from system settings
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => {
      live = false;
      off();
      sub.remove();
    };
  }, []);
  if (permission === 'granted') return null;
  const ask = permission === 'ask';
  return (
    <View style={styles.wrap}>
      <Text variant="caption" color="ink2" accessibilityLiveRegion="polite">
        {ask ? s.askNote : s.blockedNote}
      </Text>
      <Button
        label={ask ? s.ask : s.openSettings}
        tone="tile"
        onTone="ink"
        onPress={() => void (ask ? ensurePermission() : Linking.openSettings())}
      />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: space.xs } });
