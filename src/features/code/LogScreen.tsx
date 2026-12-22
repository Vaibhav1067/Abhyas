import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import {
  CONFIDENCES,
  DIFFICULTIES,
  type Difficulty,
  LOG_STATUSES,
  type LogInput,
  logProblem,
  matchProblems,
  MAX_TITLE,
  stopwatchMinutes,
  TOPICS,
  typedProblem,
} from '@/domain/code';
import { DSA_LANGUAGES, goalDefaults } from '@/domain/goals';
import { attempt, done } from '@/features/fuel/attempt';
import { DayHeader } from '@/features/fuel/components/DayHeader';
import { BackHeader, Section } from '@/features/settings/components/Section';
import { setSetting, useProfile, useSettings } from '@/features/settings/repo';
import { haptics } from '@/services/haptics';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip, ChipRow, Segmented } from '@/ui/Choice';
import { Field } from '@/ui/Field';
import { HairlineList, Row } from '@/ui/HairlineList';
import { Screen } from '@/ui/Screen';
import { clock, useNow } from '@/features/train/useNow';
import { useToday } from '@/utils/useToday';

import { logTitle } from './format';
import {
  type LogRow,
  type ProblemRow,
  saveLog,
  setLogDeleted,
  useLog,
  useProblems,
  useTags,
} from './repo';

const f = strings.codeLog;
const CONFIDENCE_KEYS = CONFIDENCES.map(String) as ['1', '2', '3', '4', '5'];

/** Whole positive numbers from a text field; '' = not given, NaN = invalid (caught by logProblem). */
const toInt = (s: string) => (s.trim() === '' ? null : Number(s.trim()));

function Stopwatch({ onStop }: { onStop: (min: number) => void }) {
  const { settings } = useSettings();
  const startedAt = settings.codeTimer;
  const now = useNow(1000, startedAt != null);
  return (
    <Chip
      role="button"
      label={startedAt != null ? f.stopwatchStop(clock(now - startedAt)) : f.stopwatchStart}
      selected={startedAt != null}
      onPress={() => {
        if (startedAt == null) return setSetting('codeTimer', Date.now());
        onStop(stopwatchMinutes(startedAt, Date.now()));
        setSetting('codeTimer', null);
      }}
    />
  );
}

type FormProps = {
  existing?: LogRow;
  initial: LogInput;
  problems: ProblemRow[];
  tags: Map<string, string[]>;
};

function Form({ existing, initial, problems, tags }: FormProps) {
  const today = useToday();
  const [v, setV] = useState(initial);
  const [query, setQuery] = useState(initial.problemId ? '' : initial.title);
  const [number, setNumber] = useState(initial.lcNumber != null ? String(initial.lcNumber) : '');
  const [time, setTime] = useState(initial.timeMin != null ? String(initial.timeMin) : '');
  const set = (p: Partial<LogInput>) => setV((x) => ({ ...x, ...p }));
  const picked = v.problemId ? problems.find((p) => p.id === v.problemId) : undefined;

  const { match, ...typed } = typedProblem(problems, picked?.title ?? query, toInt(number));

  const input: LogInput = {
    ...v,
    title: picked ? picked.title : typed.title,
    lcNumber: picked ? picked.lcNumber : typed.lcNumber,
    timeMin: toInt(time),
  };
  const problem = logProblem(input);
  const found = matchProblems(problems, query);
  // the problem this saves to comes first, so an unpicked match is never a surprise
  const matches = match ? [match, ...found.filter((p) => p.id !== match.id)] : found;

  // a second tap while the screen closes must not save twice
  const saved = useRef(false);
  function pick(p: ProblemRow) {
    haptics.selection();
    set({ problemId: p.id, difficulty: p.difficulty, tags: tags.get(p.id) ?? [] });
  }

  function save() {
    if (problem || saved.current) return;
    if (attempt(() => saveLog(input, existing?.id))) {
      saved.current = true;
      haptics.success();
      router.back();
    }
  }

  function remove() {
    if (!existing) return;
    Alert.alert(f.remove, logTitle(existing), [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.code.delete,
        style: 'destructive',
        onPress: () => done(() => setLogDeleted([existing.id], true)) && router.back(),
      },
    ]);
  }

  const url = picked?.url ?? existing?.url;

  return (
    <View style={styles.wrap}>
      {picked ? (
        <HairlineList>
          <Row
            title={logTitle(picked)}
            subtitle={strings.code.difficulties[picked.difficulty]}
            trailing={existing ? undefined : f.change}
            onPress={existing ? undefined : () => set({ problemId: null })}
          />
        </HairlineList>
      ) : (
        <>
          <Field
            label={f.search}
            placeholder={f.searchPlaceholder}
            value={query}
            onChangeText={setQuery}
            maxLength={MAX_TITLE}
            autoCorrect={false}
            error={problem === 'title' && query.length > 0 ? f.problems.title : undefined}
          />
          {matches.length ? (
            <HairlineList>
              {matches.map((p) => (
                <Row
                  key={p.id}
                  title={logTitle(p)}
                  subtitle={p === match ? f.savesHere : strings.code.difficulties[p.difficulty]}
                  onPress={() => pick(p)}
                />
              ))}
            </HairlineList>
          ) : null}
          <Field
            label={f.number}
            value={number}
            onChangeText={setNumber}
            keyboardType="number-pad"
            maxLength={5}
            error={problem === 'number' ? f.problems.number : undefined}
          />
        </>
      )}

      {/* a typed match keeps its own difficulty until it is picked */}
      {match && !picked ? null : (
        <Section label={f.difficulty}>
          <Segmented
            options={DIFFICULTIES}
            value={v.difficulty}
            onChange={(difficulty: Difficulty) => set({ difficulty })}
            labels={strings.code.difficulties}
            accessibilityLabel={f.difficulty}
          />
        </Section>
      )}
      <Section label={f.status}>
        <ChipRow>
          {LOG_STATUSES.map((st) => (
            <Chip
              key={st}
              role="radio"
              label={strings.code.statuses[st]}
              selected={v.status === st}
              onPress={() => set({ status: st })}
            />
          ))}
        </ChipRow>
      </Section>
      <Section label={f.confidence} note={f.confidenceHint}>
        <View style={styles.row}>
          {CONFIDENCE_KEYS.map((k) => (
            <Chip
              key={k}
              role="radio"
              label={k}
              accessibilityLabel={`${f.confidence} ${k}`}
              selected={v.confidence === Number(k)}
              // tapping the chosen one clears it: confidence is optional
              onPress={() => set({ confidence: v.confidence === Number(k) ? null : Number(k) })}
              style={styles.flex}
            />
          ))}
        </View>
      </Section>
      <Section label={f.day}>
        <DayHeader day={v.day} today={today} onChange={(day) => set({ day })} history={false} />
      </Section>
      <Button label={f.save} tone="dsaTile" onTone="onTile" disabled={!!problem} onPress={save} />

      <Section label={f.tags}>
        <ChipRow>
          {TOPICS.map((t) => (
            <Chip
              key={t}
              label={t}
              selected={v.tags.includes(t)}
              onPress={() =>
                set({ tags: v.tags.includes(t) ? v.tags.filter((x) => x !== t) : [...v.tags, t] })
              }
            />
          ))}
        </ChipRow>
      </Section>
      <View style={styles.time}>
        <Field
          label={f.time}
          value={time}
          onChangeText={setTime}
          keyboardType="number-pad"
          maxLength={3}
          suffix={strings.units.min}
          error={problem === 'time' ? f.problems.time : undefined}
        />
        <Stopwatch onStop={(min) => setTime(String(min))} />
      </View>
      <Field
        label={f.pattern}
        placeholder={f.patternPlaceholder}
        value={v.pattern}
        maxLength={80}
        onChangeText={(pattern) => set({ pattern })}
      />
      <Section label={f.language}>
        <ChipRow>
          {DSA_LANGUAGES.map((l) => (
            <Chip
              key={l}
              role="radio"
              label={l}
              selected={v.language === l}
              onPress={() => set({ language: l })}
            />
          ))}
        </ChipRow>
      </Section>
      <Field
        label={f.notes}
        placeholder={f.notesPlaceholder}
        value={v.notesMd}
        multiline
        maxLength={4000}
        onChangeText={(notesMd) => set({ notesMd })}
      />
      {url ? (
        <Button label={f.link} tone="tile" onTone="ink" onPress={() => Linking.openURL(url)} />
      ) : null}
      <Button label={f.save} tone="dsaTile" onTone="onTile" disabled={!!problem} onPress={save} />
      {existing ? (
        <Button label={f.remove} tone="tile" onTone="alertText" onPress={remove} />
      ) : null}
    </View>
  );
}

/**
 * Log a problem (no id), or edit a log. Prefill from the sheet / revisit (`problemId`) or a
 * LeetCode suggestion (`slug` + `title`). The essentials sit above the first Save; details below.
 */
export function LogScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    problemId?: string;
    slug?: string;
    title?: string;
  }>();
  const today = useToday();
  const existing = useLog(params.id);
  const problems = useProblems();
  const { tags, loaded: tagsLoaded } = useTags();
  const { profile, loaded: profileLoaded } = useProfile();
  const waiting = (!!params.id && !existing) || !profileLoaded || !tagsLoaded || !problems.length;

  const fromSlug = params.slug ? problems.find((p) => p.slug === params.slug) : undefined;
  const problemId = existing?.problemId ?? params.problemId ?? fromSlug?.id ?? null;
  const known = problemId ? problems.find((p) => p.id === problemId) : undefined;
  const initial: LogInput = {
    problemId: known ? problemId : null,
    lcNumber: null,
    title: known ? known.title : (params.title ?? ''),
    difficulty: known?.difficulty ?? 'medium',
    tags: (problemId && tags.get(problemId)) || [],
    day: existing?.day ?? today,
    status: existing?.status ?? 'solved_alone',
    language: existing?.language ?? profile?.dsaLanguage ?? goalDefaults.dsaLanguage,
    timeMin: existing?.timeMin ?? null,
    confidence: existing?.confidence ?? null,
    pattern: existing?.pattern ?? '',
    notesMd: existing?.notesMd ?? '',
  };

  return (
    <Screen>
      <BackHeader title={existing ? f.editTitle : f.newTitle} />
      {waiting ? null : (
        <Form
          key={existing?.id ?? problemId ?? 'new'}
          existing={existing}
          initial={initial}
          problems={problems}
          tags={tags}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  row: { flexDirection: 'row', gap: space.xs },
  flex: { flex: 1 },
  time: { gap: space.xs },
});
