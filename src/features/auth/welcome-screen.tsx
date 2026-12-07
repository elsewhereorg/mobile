import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { config } from '@/core/config';
import { isLoopback, normalizeServerUrl, probeServer, rewriteLoopback, ServerUrlError } from '@/core/server';
import { useServer } from '@/core/server-context';
import { Button, ErrorNote, Field } from '@/ui/kit';
import { Logo } from '@/ui/logo';
import { fonts, layout, usePalette } from '@/ui/theme';

/** The machine that served the JS bundle in development, e.g. "192.168.1.10:8081". */
const devHostUri = Constants.expoConfig?.hostUri ?? null;

/** On a phone or emulator `localhost` is the device itself; point it at the dev machine instead. */
const initialAddress = Platform.OS === 'web' ? config.defaultServerUrl : rewriteLoopback(config.defaultServerUrl, devHostUri);

/** Why "couldn't reach" happens most often on each platform. */
function unreachableHint(error: unknown, address: string): string | null {
  if (!(error instanceof ServerUrlError) || !error.message.startsWith('Couldn’t reach')) return null;
  if (Platform.OS === 'web') {
    const origin = typeof window === 'undefined' ? 'this page’s address' : window.location.origin;
    return `In a browser, the server must also list ${origin} in FRONTEND_ORIGINS.`;
  }
  let url = '';
  try {
    url = normalizeServerUrl(address);
  } catch {
    return null;
  }
  if (isLoopback(url)) {
    const suggestion = rewriteLoopback(url, devHostUri);
    return suggestion !== url
      ? `On a phone or emulator, localhost is the device itself. Try ${suggestion}.`
      : 'On a phone or emulator, localhost is the device itself. Use your computer’s network address instead.';
  }
  return 'The server must accept connections from your network (e.g. runserver 0.0.0.0:8000) and list this address in its allowed hosts.';
}

/** First launch: choose which Elsewhere server to use. */
export function WelcomeScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { connect } = useServer();
  const [address, setAddress] = useState(initialAddress);

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  const check = useMutation({
    mutationFn: () => probeServer(normalizeServerUrl(address)),
    onSuccess: connect,
  });
  const submit = () => {
    if (address.trim() && !check.isPending) check.mutate();
  };
  const hint = unreachableHint(check.error, address);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.root, { backgroundColor: p.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <Logo size={56} />
          <Text style={[styles.wordmark, styles.afterLogo, { color: p.text }]}>Welcome to Elsewhere!</Text>
          <Text style={[styles.lead, { color: p.textSecondary }]}>
            Elsewhere is self-hosted. Enter the address of the server your account lives on.
          </Text>
        </View>
        <View style={styles.form}>
          <Field
            label="Server URL"
            value={address}
            onChangeText={(text) => {
              setAddress(text);
              if (check.error) check.reset();
            }}
            placeholder="http://192.168.1.20:8000"
            hint="http:// and https:// both work. Without one, http:// is assumed."
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="url"
            keyboardType="url"
            textContentType="URL"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          <ErrorNote error={check.error} />
          {hint ? <Text style={[styles.note, { color: p.textTertiary }]}>{hint}</Text> : null}
          <Button label="Continue" variant="primary" disabled={!address.trim()} loading={check.isPending} onPress={submit} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: layout.pageGutter + 8, justifyContent: 'space-between', gap: 32 },
  brand: { gap: 12 },
  afterLogo: { marginTop: 12 },
  wordmark: { fontFamily: fonts.brand, fontSize: 40, lineHeight: 44, letterSpacing: -1.5 },
  lead: { fontFamily: fonts.text, fontSize: 17, lineHeight: 26 },
  form: { gap: 14 },
  note: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 17 },
});
