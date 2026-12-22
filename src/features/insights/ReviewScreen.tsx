import { router, useLocalSearchParams } from 'expo-router';
import { CaretLeft, CaretRight } from 'phosphor-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import {
  compareWeek,
  metricsSnapshot,
  reviewWeek,
  visibleMetrics,
  weekSpans,
} from '@/domain/insights';
import { done } from '@/features/fuel/attempt';
import { BackHeader } from '@/features/settings/components/Section';
import { useSettings } from '@/features/settings/repo';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { addDays, type DayKey, weekStart } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { WeekCompare } from './components/WeekCompare';
import { rangeText } from './format';
import type { ReviewText } from './ops';
import { saveReview, useDailyData, useReviews, useTargets } from './repo';

const r = strings.review;
const PROMPTS = ['wentWell', 'gotInWay', 'changeNext'] as const;
const SAVE_AFTER_MS = 600;
const MAX_ANSWER = 2000;

/**
 * The three answers. Saved shortly after typing stops, and at once when the app goes to the
 * background or the screen closes, so nothing typed is lost.
 */
function ReviewForm({
  week,
  initial,
  metrics,
  stored,
  over,
}: {
  week: DayKey;
  initial: ReviewText;
  /** null while the numbers load */
  metrics: Record<string, number> | null;
  /** the numbers already saved with this review */
  stored: Record<string, number> | null;
  /** the week has ended, so its saved numbers are final */
  over: boolean;
}) {
  const [text, setText] = useState(initial);
  const unsaved = useRef<ReviewText | null>(null);
  // remembered, because emptying the answers for a moment removes the stored review
  const kept = useRef(stored);
  const snapshot = useRef(metrics);
  useEffect(() => {
    if (stored) kept.current = stored;
    snapshot.current = over && kept.current ? kept.current : metrics;
  }, [metrics, stored, over]);

  const flush = useCallback(() => {
    const draft = unsaved.current;
    if (draft && done(() => saveReview(week, draft, snapshot.current))) unsaved.current = null;
  }, [week]);
  useEffect(() => {
    const timer = setTimeout(flush, SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [text, flush]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state !== 'active' && flush());
    return () => {
      sub.remove();
      flush();
    };
  }, [flush]);

  function set(key: (typeof PROMPTS)[number], value: string) {
    const next = { ...text, [key]: value };
    unsaved.current = next;
    setText(next);
  }

  return (
    <View style={styles.form}>
      {PROMPTS.map((key) => (
        <Field
          key={key}
          label={r.prompts[key]}
          value={text[key]}
          onChangeText={(v) => set(key, v)}
          multiline
          maxLength={MAX_ANSWER}
        />
      ))}
      <Text variant="caption" color="ink2">
        {r.autosave}
      </Text>
      <Button label={r.done} onPress={() => router.back()} />
    </View>
  );
}

/** The weekly review: the week's numbers against the week before, then three short questions. */
export function ReviewScreen() {
  const { c } = useTheme();
  const param = useLocalSearchParams<{ week?: string }>().week;
  const today = useToday();
  // the default week is fixed on open: past Sunday midnight the review must not jump to a new one
  const [opened] = useState(today);
  const week = reviewWeek(param, param ? today : opened);
  const { settings } = useSettings();
  const targets = useTargets();
  const { reviews, loaded: reviewsLoaded } = useReviews();
  const spans = weekSpans(week, today);
  const { data, loaded } = useDailyData({ from: spans.before.from, to: spans.now.to }, today);
  const saved = reviews.find((x) => x.weekStartDay === week);

  const ready = loaded && targets.loaded;
  const rows = compareWeek(data, visibleMetrics(settings.modules), week, today, targets.firstDay);
  const atCurrent = week >= weekStart(today);
  const go = (days: number) => router.setParams({ week: addDays(week, days) });

  return (
    <Screen>
      <BackHeader title={r.title} />
      <View style={styles.weeks}>
        <PressableScale
          haptic
          hitSlop={8}
          accessibilityLabel={r.prevWeek}
          onPress={() => go(-7)}
          style={styles.caret}
        >
          <CaretLeft size={22} weight="bold" color={c.ink} />
        </PressableScale>
        <Text variant="verb" style={styles.week} accessibilityLiveRegion="polite">
          {atCurrent ? r.thisWeek : rangeText({ from: week, to: addDays(week, 6) }, today)}
        </Text>
        <PressableScale
          haptic
          hitSlop={8}
          disabled={atCurrent}
          accessibilityLabel={r.nextWeek}
          accessibilityState={{ disabled: atCurrent }}
          onPress={() => go(7)}
          style={[styles.caret, atCurrent && styles.off]}
        >
          <CaretRight size={22} weight="bold" color={c.ink} />
        </PressableScale>
      </View>
      {ready && rows.length ? <WeekCompare rows={rows} spans={spans} today={today} /> : null}
      {reviewsLoaded ? (
        <ReviewForm
          key={week}
          week={week}
          initial={{
            wentWell: saved?.wentWell ?? '',
            gotInWay: saved?.gotInWay ?? '',
            changeNext: saved?.changeNext ?? '',
          }}
          metrics={ready ? metricsSnapshot(rows) : null}
          stored={saved?.metricsSnapshot ?? null}
          over={!spans.partial}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  weeks: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  week: { minWidth: 130, textAlign: 'center' },
  caret: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
  form: { gap: space.md, marginTop: space.md },
});
