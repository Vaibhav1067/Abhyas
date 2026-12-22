import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AppSettings } from '@/domain/settings';
import { setSetting } from '@/features/settings/repo';
import { type SyncResult, syncLeetcode } from '@/services/leetcodeService';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoTile } from '@/ui/BentoTile';
import { Chip } from '@/ui/Choice';
import { DotNumber } from '@/ui/DotNumber';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';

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
 * suggests; never touches the user's logs. Offline it hides; other failures get one calm line.
 */
export function LeetcodeTile({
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
    // once per mount: a username change remounts this tile (it is keyed by username)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (state === 'offline') return null;
  // a log newer than the sync isn't in its total yet: using that count would cancel the new solve
  const before = sync && sync.at > lastLogAt ? Math.max(0, sync.total - loggedSolved) : null;
  const suggestions = (sync?.recent ?? [])
    .filter((p) => !loggedSlugs.has(p.slug))
    .slice(0, SUGGESTIONS);

  return (
    <>
      {/* no label on the tile: it would hide the Sync button from TalkBack */}
      <BentoTile rows={2}>
        <View style={styles.top}>
          <Text variant="label" color="onTile2">
            {strings.leetcode.label}
          </Text>
          <Chip
            label={state === 'syncing' ? strings.leetcode.syncing : strings.leetcode.sync}
            role="button"
            selected={false}
            onPress={() => state !== 'syncing' && run()}
            style={styles.chip}
          />
        </View>
        <View style={styles.bottom}>
          {sync ? (
            <>
              <DotNumber value={sync.total} size={38} color="onTile" />
              <Text variant="caption" color="onTile2">
                {strings.leetcode.split(sync.easy, sync.medium, sync.hard)}
              </Text>
            </>
          ) : null}
          {state === 'changed' || state === 'notFound' ? (
            <Text variant="caption" color="alertText" accessibilityLiveRegion="polite">
              {state === 'changed' ? strings.leetcode.failed : strings.leetcode.notFound}
            </Text>
          ) : null}
        </View>
      </BentoTile>
      {before !== null && before !== solvedBefore ? (
        <HairlineList>
          <Row
            title={strings.leetcode.useCount}
            subtitle={strings.leetcode.useCountNote(before)}
            onPress={() => setSetting('dsaSolvedBefore', before)}
          />
        </HairlineList>
      ) : null}
      {suggestions.length ? (
        <>
          <Text variant="label" color="ink2" style={styles.section}>
            {strings.leetcode.suggest}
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
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  chip: { minHeight: 44 },
  bottom: { marginTop: 'auto', gap: 2 },
  section: { marginTop: space.sm },
});
