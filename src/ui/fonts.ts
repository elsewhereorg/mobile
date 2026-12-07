import {
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
  Geist_800ExtraBold,
} from '@expo-google-fonts/geist';
import { Newsreader_400Regular, Newsreader_400Regular_Italic } from '@expo-google-fonts/newsreader';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';

/** The web app's three families: Geist (UI), Newsreader (reading text), Space Grotesk (brand/headings). */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    Geist_800ExtraBold,
    Newsreader_400Regular,
    Newsreader_400Regular_Italic,
    SpaceGrotesk_700Bold,
  });
  // On a font load error, render with system fonts rather than a blank app.
  return loaded || error != null;
}
