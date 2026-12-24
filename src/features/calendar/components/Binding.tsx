import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { bento } from '@/theme/tokens';

import { page } from '../look';

const LOOPS = 9;
/** how far the wire stands above the page */
const OVER = 9;

/** The pages still to come, as edges under the shown one. */
export function Pad() {
  const { c } = useTheme();
  return (
    <>
      <View style={[styles.sheet, styles.deep, { backgroundColor: c.separator }]} />
      <View style={[styles.sheet, styles.next, { backgroundColor: c.dotOff }]} />
    </>
  );
}

/** The wire along the top edge: twin loops through punched holes. */
export function Wire() {
  const { c } = useTheme();
  return (
    <View pointerEvents="none" style={styles.wire}>
      {Array.from({ length: LOOPS }, (_, i) => (
        <View key={i} style={styles.loop}>
          <View style={[styles.hole, { backgroundColor: c.bg }]} />
          {[0, 1].map((k) => (
            <View key={k} style={[styles.strand, { backgroundColor: c.wire }]}>
              <View style={[styles.shine, { backgroundColor: c.wireShine }]} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    height: page.height,
    borderRadius: bento.radius,
    borderCurve: 'continuous',
  },
  next: { top: 5, left: 5, right: 5 },
  deep: { top: 10, left: 10, right: 10 },
  wire: {
    position: 'absolute',
    top: -OVER,
    left: 28,
    right: 28,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  loop: { width: 11, height: 30, flexDirection: 'row', justifyContent: 'center', gap: 1 },
  hole: { position: 'absolute', bottom: 0, width: 11, height: 11, borderRadius: 6 },
  strand: { width: 4, height: 25, borderRadius: 2, alignItems: 'center' },
  shine: { width: 1, height: 19, marginTop: 3, borderRadius: 1 },
});
