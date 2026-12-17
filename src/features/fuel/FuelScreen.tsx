import { StyleSheet, View } from 'react-native';

import { fuelMock as m } from '@/features/today/mock';
import { strings } from '@/strings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { BentoRow, BentoTile } from '@/ui/BentoTile';
import { DotNumber } from '@/ui/DotNumber';
import { HairlineList, Row } from '@/ui/HairlineList';
import { LavaFill } from '@/ui/LavaFill';
import { Screen } from '@/ui/Screen';
import { Sticker } from '@/ui/Sticker';
import { Headline, Text } from '@/ui/Text';

import { QuickAddTiles } from './QuickAddTiles';

/** Static M1 mock of Fuel: the lava lamp hero, quick-add tiles beside it, today's meals below. */
export function FuelScreen() {
  const { c } = useTheme();
  const { value, goal } = m.protein;
  const level = value / goal;
  return (
    <Screen>
      <View style={styles.header}>
        <Headline>{strings.fuel.title(goal - value)}</Headline>
      </View>
      <BentoRow>
        <BentoTile
          tone="proteinTile"
          rows={4}
          clip
          accessibilityLabel={`${value} ${strings.fuel.goal(goal)}`}
        >
          <LavaFill level={level} color={c.lava} blobs={3} />
          <Text variant="label" color="onTile2">
            {strings.today.protein}
          </Text>
          <View style={styles.bottom}>
            <DotNumber value={value} size={72} color={level > 0.4 ? 'onLava' : 'onTile'} />
            <Text variant="label" color={level > 0.4 ? 'onLava' : 'onTile'}>
              {strings.fuel.goal(goal)}
            </Text>
          </View>
        </BentoTile>
        <QuickAddTiles />
      </BentoRow>

      <Text variant="label" color="ink2" style={styles.section} accessibilityRole="header">
        {`${strings.fuel.meals} · ${m.meals.length}`}
      </Text>
      <HairlineList>
        {m.meals.map((meal) => (
          <Row
            key={meal.time}
            title={meal.title}
            leading={
              <Text variant="label" color="ink2" tabular style={styles.time}>
                {meal.time}
              </Text>
            }
            trailing={
              <View style={styles.grams}>
                {meal.best ? (
                  <Sticker
                    label={strings.stickers.bestYet}
                    tilt={-6}
                    delay={900}
                    style={styles.best}
                  />
                ) : null}
                <DotNumber value={meal.grams} size={24} />
                <Text variant="label" color="ink2">
                  {strings.units.g}
                </Text>
              </View>
            }
          />
        ))}
      </HairlineList>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: space.xs, marginTop: space.lg },
  bottom: { marginTop: 'auto' },
  section: { marginTop: space.md },
  time: { width: 40 },
  best: { marginRight: 6 },
  grams: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
