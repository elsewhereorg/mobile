/**
 * Design tokens ported 1:1 from the Elsewhere web app (src/index.css, :root and
 * [data-theme='light']). The web app picks a theme manually; natively we follow
 * the system appearance.
 */
import { useColorScheme } from 'react-native';

export interface Palette {
  background: string;
  sidebar: string;
  surface: string;
  surfaceRaised: string;
  surfaceSoft: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  border: string;
  borderStrong: string;
  route: string;
  accent: string;
  accentHover: string;
  accentStrong: string;
  accentSoft: string;
  accentForeground: string;
  coral: string;
  lavender: string;
  leaf: string;
  danger: string;
  /** Messenger bubbles (web --mx-sent / --mx-recv). */
  bubbleSent: string;
  bubbleSentText: string;
  bubbleReceived: string;
}

export const dark: Palette = {
  background: '#17181b',
  sidebar: '#1d1e22',
  surface: '#212226',
  surfaceRaised: '#2c2e33',
  surfaceSoft: '#282a2e',
  text: '#ededee',
  textSecondary: '#b0b2b6',
  textTertiary: '#85888e',
  border: '#36383d',
  borderStrong: '#4c4f55',
  route: '#3a3c41',
  accent: '#54575d',
  accentHover: '#686c73',
  accentStrong: '#a9adb4',
  accentSoft: '#2b2d31',
  accentForeground: '#ffffff',
  coral: '#ffb938',
  lavender: '#b5a6e2',
  leaf: '#7fd1a8',
  danger: '#ff8f7a',
  bubbleSent: '#3d4a5c',
  bubbleSentText: '#f2f4f7',
  bubbleReceived: '#2c2e33',
};

export const light: Palette = {
  background: '#ecedef',
  sidebar: '#ecedef',
  surface: '#f6f6f7',
  surfaceRaised: '#ffffff',
  surfaceSoft: '#e0e1e4',
  text: '#111214',
  textSecondary: '#46484d',
  textTertiary: '#65686e',
  border: '#d4d5d9',
  borderStrong: '#aaacb2',
  route: '#b0b2b8',
  accent: '#3b3e44',
  accentHover: '#26282c',
  accentStrong: '#2e3035',
  accentSoft: '#dcdde0',
  accentForeground: '#ffffff',
  coral: '#c77700',
  lavender: '#6b5fb5',
  leaf: '#2f7a58',
  danger: '#b8412f',
  bubbleSent: '#3b3e44',
  bubbleSentText: '#ffffff',
  bubbleReceived: '#ffffff',
};

export function usePalette(): Palette {
  return useColorScheme() === 'light' ? light : dark;
}

/** Font families registered in src/ui/fonts.ts (web: --font-ui / --font-text / --font-brand). */
export const fonts = {
  ui: 'Geist_400Regular',
  uiMedium: 'Geist_500Medium', // web 550
  uiSemiBold: 'Geist_600SemiBold', // web 600/650
  uiBold: 'Geist_700Bold', // web 700/750
  uiExtraBold: 'Geist_800ExtraBold',
  text: 'Newsreader_400Regular',
  textItalic: 'Newsreader_400Regular_Italic',
  brand: 'SpaceGrotesk_700Bold', // web 800 (Space Grotesk tops out at 700)
} as const;

/** Spacing measured from the web app's phone-width layout (≤650px breakpoint). */
export const layout = {
  pageGutter: 17,
  avatar: 36,
  headerGap: 13,
  /** Content and actions are indented to line up with the author name. */
  contentIndent: 52,
  mediaRadius: 4,
} as const;
