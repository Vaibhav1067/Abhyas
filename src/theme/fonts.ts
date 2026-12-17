import { BricolageGrotesque_500Medium } from '@expo-google-fonts/bricolage-grotesque/500Medium';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { Doto_800ExtraBold } from '@expo-google-fonts/doto/800ExtraBold';
import { Doto_900Black } from '@expo-google-fonts/doto/900Black';
import { NotoSerifDevanagari_400Regular } from '@expo-google-fonts/noto-serif-devanagari/400Regular';
import { PermanentMarker_400Regular } from '@expo-google-fonts/permanent-marker/400Regular';
import { RubikMonoOne_400Regular } from '@expo-google-fonts/rubik-mono-one/400Regular';

import { font } from './tokens';

/** Keys are the family names used in `tokens.font`. */
export const fontAssets = {
  [font.ui]: BricolageGrotesque_500Medium,
  [font.uiBold]: BricolageGrotesque_800ExtraBold,
  [font.dot]: Doto_900Black,
  [font.dotLight]: Doto_800ExtraBold,
  [font.marker]: PermanentMarker_400Regular,
  [font.cutout]: RubikMonoOne_400Regular,
  [font.devanagari]: NotoSerifDevanagari_400Regular,
};
