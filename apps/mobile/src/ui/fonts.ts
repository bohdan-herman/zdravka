import { AtkinsonHyperlegibleNext_400Regular } from '@expo-google-fonts/atkinson-hyperlegible-next/400Regular';
import { AtkinsonHyperlegibleNext_600SemiBold } from '@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold';
import { AtkinsonHyperlegibleNext_700Bold } from '@expo-google-fonts/atkinson-hyperlegible-next/700Bold';
import { theme } from '@zdravka/tokens/native';

/** The three weights the design uses (02 § 2), keyed by the token family names. */
export const FONT_ASSETS = {
  [theme.fontFamily.regular]: AtkinsonHyperlegibleNext_400Regular,
  [theme.fontFamily.semibold]: AtkinsonHyperlegibleNext_600SemiBold,
  [theme.fontFamily.bold]: AtkinsonHyperlegibleNext_700Bold,
};
