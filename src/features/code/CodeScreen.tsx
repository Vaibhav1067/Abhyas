import { StyleSheet, View } from 'react-native';

import { codeMock as m } from '@/features/today/mock';
import { strings } from '@/strings';
import { space } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { DotNumber } from '@/ui/DotNumber';
import { Screen } from '@/ui/Screen';
import { Sticker } from '@/ui/Sticker';
import { SummitMap } from '@/ui/SummitMap';
import { Headline, Text } from '@/ui/Text';

/** Static M1 mock of Code: the summit map, then pace / today / days-left tiles. */
export function CodeScreen() {
  return (
    <Screen>
      <View style={styles.header}>
        <Headline>{strings.code.title}</Headline>
      </View>
      <BentoTile
        tone="map"
        rows={5}
        clip
        accessibilityLabel={`Camp ${m.camp} ${strings.code.camp(m.summit)}`}
      >
        <SummitMap camp={m.camp} summit={m.summit} />
        <Sticker label={strings.stickers.reviewDue(m.reviewsDue)} tilt={-5} delay={800} />
        <View style={[styles.bottom, styles.right]}>
          <DotNumber value={m.camp} size={72} />
          <Text variant="label">{strings.code.camp(m.summit)}</Text>
        </View>
      </BentoTile>
      <BentoRow>
        <BentoTile tone="dsaTile">
          <Text variant="label" color="onTile2">
            {strings.code.pace}
          </Text>
          <View style={styles.bottom}>
            <DotNumber value={m.pace} size={38} color="onTile" />
          </View>
        </BentoTile>
        <BentoTile>
          <Text variant="label" color="onTile2">
            {strings.code.today}
          </Text>
          <View style={styles.bottom}>
            <DotNumber value={m.today} size={38} color="onTile" />
          </View>
        </BentoTile>
        <BentoTile tone="inkTile">
          <Text variant="label" color="onInkTile">
            {strings.code.daysLeft}
          </Text>
          <View style={styles.bottom}>
            <DotNumber value={m.daysLeft} size={38} color="streak" />
          </View>
        </BentoTile>
      </BentoRow>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: space.xs, marginTop: space.lg },
  bottom: { marginTop: 'auto' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
});
