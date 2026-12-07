import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import { config } from '@/core/config';
import { AppProviders } from '@/core/providers';
import { useViewer } from '@/core/query/app-queries';
import { ServerRepositoryProvider, useServer } from '@/core/server-context';
import { SignInScreen } from '@/features/auth/sign-in-screen';
import { WelcomeScreen } from '@/features/auth/welcome-screen';
import { useAppBadge, useNotificationTaps, usePushRegistration } from '@/features/notifications/push';
import { useAppFonts } from '@/ui/fonts';
import { dark, fonts, light, usePalette } from '@/ui/theme';

void SplashScreen.preventAutoHideAsync();

function navigationTheme(scheme: 'light' | 'dark'): Theme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const p = scheme === 'dark' ? dark : light;
  return {
    ...base,
    colors: {
      ...base.colors,
      background: p.background,
      card: p.sidebar,
      text: p.text,
      border: p.border,
      primary: p.accentStrong,
      notification: p.coral,
    },
  };
}

/** Bottom sheet that grows to full height: composers and pickers. */
const sheet = {
  presentation: 'formSheet' as const,
  sheetAllowedDetents: [0.6, 1],
  sheetGrabberVisible: true,
  headerShown: true,
};

/** Welcome (choose a server) → sign in → the app. Mock mode skips straight to the app. */
function AppNavigator() {
  const { server } = useServer();
  if (!config.useMocks && !server) return <WelcomeScreen />;
  return (
    <ServerRepositoryProvider url={server?.url ?? null}>
      <SessionNavigator serverUrl={server?.url ?? null} />
    </ServerRepositoryProvider>
  );
}

function SessionNavigator({ serverUrl }: { serverUrl: string | null }) {
  const repository = useRepository();
  const viewer = useViewer();
  const waiting = repository.requiresSignIn && viewer.isPending;
  usePushRegistration(serverUrl, viewer.data?.id ?? null);

  useEffect(() => {
    if (!waiting) void SplashScreen.hideAsync();
  }, [waiting]);

  if (waiting) return null;
  if (repository.requiresSignIn && !viewer.data) return <SignInScreen />;

  return <SignedInStack />;
}

/** Hooks here run only while signed in, so taps and badge counts never hit the API signed out. */
function SignedInStack() {
  const p = usePalette();
  useNotificationTaps();
  useAppBadge();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: p.background },
        headerTintColor: p.text,
        headerTitleStyle: { fontFamily: fonts.uiBold, fontSize: 16 },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: p.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Home' }} />
      <Stack.Screen name="compose" options={{ ...sheet, title: 'New post' }} />
      <Stack.Screen name="ask" options={{ ...sheet, title: 'Ask a question' }} />
      <Stack.Screen name="new-discussion" options={{ ...sheet, title: 'New discussion' }} />
      <Stack.Screen name="new-world" options={{ ...sheet, title: 'Start a World' }} />
      <Stack.Screen name="new-chat" options={{ ...sheet, title: 'New message' }} />
      <Stack.Screen name="edit-profile" options={{ ...sheet, title: 'Edit profile' }} />
      <Stack.Screen name="comments/[id]" options={{ ...sheet, title: 'Comments' }} />
      <Stack.Screen name="new-moment" options={{ presentation: 'fullScreenModal', title: 'New moment' }} />
      <Stack.Screen name="write" options={{ presentation: 'fullScreenModal', title: 'Write' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="report" options={{ ...sheet, title: 'Report' }} />
      <Stack.Screen name="blocked" options={{ title: 'Blocked and muted' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme() === 'light' ? 'light' : 'dark';
  const fontsReady = useAppFonts();

  // Hold the native splash until the web app's fonts are registered, so text never re-flows.
  if (!fontsReady) return null;

  return (
    <AppProviders>
      <ThemeProvider value={navigationTheme(scheme)}>
        <AppNavigator />
      </ThemeProvider>
    </AppProviders>
  );
}
