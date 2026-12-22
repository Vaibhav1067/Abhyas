import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { APP_NAME } from '@/config/app';
import { AUTO_BACKUPS_KEPT, type Backup, backupSummary } from '@/domain/backup';
import {
  listSafetyCopies,
  openSafetyCopy,
  pickBackup,
  type PickResult,
  restoreBackup,
  shareBackup,
} from '@/services/backup';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { ToggleLine } from './components/NotificationsEditor';
import { BackHeader, Section } from './components/Section';
import { setSetting, useSettings } from './repo';

const s = strings.backup;
const when = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Settings → backup: export through the share sheet; restore with a preview and a confirmation. */
export function BackupScreen() {
  const { settings } = useSettings();
  const [preview, setPreview] = useState<Backup | null>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copies, setCopies] = useState(listSafetyCopies);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch (e) {
      console.warn('[backup]', e);
      setMessage({ text: s.failed, bad: true });
    } finally {
      setCopies(listSafetyCopies());
      setBusy(false);
    }
  }

  const exportNow = () =>
    run(async () => {
      await shareBackup();
      setMessage({ text: s.exported });
    });

  const open = (read: () => Promise<PickResult>) =>
    run(async () => {
      setPreview(null);
      const r = await read();
      if (r.kind === 'problem') {
        const where = r.table ? ` ${s.problemAt(r.table, r.column)}` : '';
        setMessage({ text: s.problems(APP_NAME)[r.problem] + where, bad: true });
      }
      if (r.kind === 'ok') setPreview(r.backup);
    });

  function confirmRestore(b: Backup) {
    Alert.alert(s.confirmTitle, s.confirmBody, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: s.replace,
        style: 'destructive',
        onPress: () =>
          run(async () => {
            await restoreBackup(b);
            setPreview(null);
            haptics.success();
            setMessage({ text: s.restored });
          }),
      },
    ]);
  }

  return (
    <Screen>
      <BackHeader title={s.title} />

      <Section label={s.exportLabel} note={s.exportNote}>
        <Button
          label={s.exportVerb}
          tone="dsaTile"
          onTone="onTile"
          disabled={busy}
          onPress={exportNow}
        />
      </Section>

      <Section label={s.importLabel} note={s.importNote}>
        <Button label={s.importVerb} disabled={busy} onPress={() => open(pickBackup)} />
      </Section>

      {message ? (
        <Text color={message.bad ? 'alertText' : 'ink'} accessibilityLiveRegion="polite">
          {message.text}
        </Text>
      ) : null}

      {preview ? <Preview backup={preview} busy={busy} onReplace={confirmRestore} /> : null}

      <Section label={s.copies} note={s.copiesNote}>
        {copies.length ? (
          <HairlineList>
            {copies.map(({ name, at }) => (
              <Row
                key={name}
                title={when(at)}
                onPress={busy ? undefined : () => open(() => openSafetyCopy(name))}
              />
            ))}
          </HairlineList>
        ) : (
          <EmptyState note={s.copiesEmpty} rows={1} />
        )}
      </Section>

      <Section label={s.auto} note={s.autoNote(AUTO_BACKUPS_KEPT)}>
        <ToggleLine
          label={s.auto}
          note={settings.lastAutoBackupAt ? s.lastAuto(when(settings.lastAutoBackupAt)) : s.never}
          value={settings.autoBackup}
          onChange={(v) => setSetting('autoBackup', v)}
        />
      </Section>
    </Screen>
  );
}

/** What the chosen file holds. An empty backup can't be restored: it would only wipe the phone. */
function Preview({
  backup,
  busy,
  onReplace,
}: {
  backup: Backup;
  busy: boolean;
  onReplace: (b: Backup) => void;
}) {
  const summary = backupSummary(backup);
  return (
    <Section label={`${s.preview} ${when(backup.exportedAt)}`}>
      {summary.length ? (
        <HairlineList>
          {summary.map((t) => (
            <Row
              key={t.table}
              title={s.tables[t.table] ?? t.table}
              trailing={s.previewRows(t.rows)}
            />
          ))}
        </HairlineList>
      ) : (
        <EmptyState note={s.previewEmpty} rows={1} />
      )}
      <View style={styles.gap} />
      <Button
        label={s.replace}
        tone="cta"
        onTone="onCta"
        disabled={busy || !summary.length}
        onPress={() => onReplace(backup)}
      />
    </Section>
  );
}

const styles = StyleSheet.create({ gap: { height: space.xs } });
