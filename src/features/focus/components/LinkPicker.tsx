import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { matchProblems } from '@/domain/code';
import type { FocusLink } from '@/domain/focus';
import { compareTasks } from '@/domain/tasks';
import { logTitle } from '@/features/code/format';
import type { ProblemRow } from '@/features/code/repo';
import type { TaskRow } from '@/features/tasks/repo';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Choice';
import { Field } from '@/ui/Field';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Text } from '@/ui/Text';

const f = strings.focus;
const LIMIT = 5;

type Props = {
  /** the kinds whose module is on */
  kinds: FocusLink['kind'][];
  link: FocusLink | null;
  tasks: TaskRow[];
  problems: ProblemRow[];
  onPick: (link: FocusLink | null) => void;
};

/** Sheet content: search open tasks (soonest first) or problems, and pick one. */
export function LinkPicker({ kinds, link, tasks, problems, onPick }: Props) {
  const [kind, setKind] = useState(link && kinds.includes(link.kind) ? link.kind : kinds[0]);
  const [query, setQuery] = useState('');
  const matches = useMemo(() => {
    if (kind === 'problem')
      return matchProblems(problems, query, LIMIT).map((p) => ({ id: p.id, title: logTitle(p) }));
    const q = query.trim().toLowerCase();
    return tasks
      .filter((t) => t.completedAt == null && t.title.toLowerCase().includes(q))
      .sort(compareTasks)
      .slice(0, LIMIT);
  }, [kind, query, tasks, problems]);

  return (
    <View style={styles.form}>
      {kinds.length > 1 ? (
        <Segmented
          options={kinds}
          value={kind}
          onChange={setKind}
          labels={f.linkKinds}
          accessibilityLabel={f.link}
        />
      ) : null}
      <Field
        label={f.linkSearch[kind]}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        input={BottomSheetTextInput}
      />
      {matches.length ? (
        <HairlineList>
          {matches.map((m) => (
            <Row key={m.id} title={m.title} onPress={() => onPick({ kind, id: m.id })} />
          ))}
        </HairlineList>
      ) : kind === 'task' || query.trim() ? (
        <Text variant="caption" color="ink2" accessibilityLiveRegion="polite">
          {f.linkNoMatch}
        </Text>
      ) : null}
      {link ? (
        <Button label={f.linkRemove} tone="tile" onTone="ink" onPress={() => onPick(null)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: space.md } });
