import { router } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { METRICS } from '@/domain/insights';
import { BackHeader } from '@/features/settings/components/Section';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';
import { EmptyState } from '@/ui/EmptyState';
import { Separator } from '@/ui/HairlineList';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';
import { addDays, type DayKey } from '@/utils/dates';
import { useToday } from '@/utils/useToday';

import { metricText, rangeText } from './format';
import { type ReviewRow, useReviews } from './repo';

const s = strings.insights;

function ReviewItem({ review, today }: { review: ReviewRow; today: DayKey }) {
  const week = review.weekStartDay;
  const title = rangeText({ from: week, to: addDays(week, 6) }, today);
  const answer = review.wentWell ?? review.changeNext ?? review.gotInWay ?? '';
  // the numbers as they stood when the review was written
  const numbers = METRICS.flatMap((k) => {
    const n = review.metricsSnapshot?.[k];
    return n === undefined ? [] : `${s.metrics[k]} ${metricText(k, n)}`;
  }).join(' · ');
  return (
    <PressableScale
      haptic
      accessibilityLabel={[title, answer, numbers].filter(Boolean).join('. ')}
      onPress={() => router.push({ pathname: '/insights/review', params: { week } })}
      style={styles.item}
    >
      <Text variant="verb">{title}</Text>
      <Text numberOfLines={2}>{answer}</Text>
      {numbers ? (
        <Text variant="caption" color="ink2" numberOfLines={2}>
          {numbers}
        </Text>
      ) : null}
    </PressableScale>
  );
}

/** Every weekly review, newest first (virtualised). */
export function ReviewsScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { reviews, loaded } = useReviews();
  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingTop: insets.top + space.xs }]}>
      <FlatList
        data={reviews}
        keyExtractor={(x) => x.id}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space.xl }]}
        ListHeaderComponent={<BackHeader title={strings.review.pastTitle} />}
        renderItem={({ item }) => <ReviewItem review={item} today={today} />}
        ListEmptyComponent={
          loaded ? (
            <EmptyState
              note={strings.review.empty}
              onPress={() => router.push('/insights/review')}
            />
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: bento.side },
  item: { paddingVertical: space.sm, gap: space.xxs },
});
