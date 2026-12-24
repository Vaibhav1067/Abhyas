import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import type { AppSettings } from '@/domain/settings';
import { setSetting } from '@/features/settings/repo';
import { type SyncResult, syncLeetcode } from '@/services/leetcodeService';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';

const t = strings.leetcode;
/** Sync on open when the last one is older than this. */
const STALE_MS = 12 * 60 * 60 * 1000;
const SUGGESTIONS = 5;

type Props = {
  username: string;
  sync: AppSettings['leetcodeSync'];
  solvedBefore: number;
  /** distinct problems solved in the app's own logs */
  loggedSolved: number;
  loggedSlugs: Set<string>;
  /** when a log was last saved or edited */
  lastLogAt: number;
};

/**
 * LeetCode's public counts and recent accepted problems not logged yet. Only fills counts and
 * suggests; never touches the user's logs. A tap syncs. Offline it hides; other failures get one
 * calm line.
 */
export function LeetcodeRows({
  username,
  sync,
  solvedBefore,
  loggedSolved,
  loggedSlugs,
  lastLogAt,
}: Props) {
  const [state, setState] = useState<'idle' | 'syncing' | 'offline' | 'notFound' | 'changed'>(
    'idle',
  );
  const started = useRef(false);

  function apply(r: SyncResult) {
    if (!r.ok) return setState(r.reason);
    setSetting('leetcodeSync', { ...r.stats, at: Date.now() });
    setState('idle');
  }

  function run() {
    setState('syncing');
    void syncLeetcode(username).then(apply);
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!sync || Date.now() - sync.at > STALE_MS) void syncLeetcode(username).then(apply);
    // once per mount: a username change remounts this (it is keyed by username)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (state === 'offline') return null;
  // a log newer than the sync isn't in its total yet: using that count would cancel the new solve
  const before = sync && sync.at > lastLogAt ? Math.max(0, sync.total - loggedSolved) : null;
  const suggestions = (sync?.recent ?? [])
    .filter((p) => !loggedSlugs.has(p.slug))
    .slice(0, SUGGESTIONS);

  const trouble = state === 'changed' ? t.failed : state === 'notFound' ? t.notFound : undefined;
  const subtitle = trouble ?? (sync ? t.split(sync.easy, sync.medium, sync.hard) : undefined);
  return (
    <>
      <HairlineList>
        <Row
          title={t.label}
          subtitle={subtitle}
          subtitleColor={trouble ? 'alertText' : 'ink2'}
          trailing={state === 'syncing' ? t.syncing : sync ? String(sync.total) : undefined}
          accessibilityLabel={[t.label, sync && t.solved(sync.total), subtitle, t.sync]
            .filter(Boolean)
            .join(', ')}
          onPress={() => state !== 'syncing' && run()}
        />
        {before !== null && before !== solvedBefore ? (
          <Row
            title={t.useCount}
            subtitle={t.useCountNote(before)}
            onPress={() => setSetting('dsaSolvedBefore', before)}
          />
        ) : null}
      </HairlineList>
      {suggestions.length ? (
        <>
          <Text variant="label" color="ink2" style={styles.section}>
            {t.suggest}
          </Text>
          <HairlineList>
            {suggestions.map((p) => (
              <Row
                key={p.slug}
                title={p.title}
                onPress={() =>
                  router.push({ pathname: '/code/log', params: { slug: p.slug, title: p.title } })
                }
              />
            ))}
          </HairlineList>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.sm },
});
