import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Profile } from '@/core/content/social';
import { useRepository } from '@/core/api/repository-context';
import { appKeys } from '@/core/query/app-queries';
import { displayHost } from '@/core/server';
import { useServer } from '@/core/server-context';
import { Button, ErrorNote, Field } from '@/ui/kit';
import { Logo } from '@/ui/logo';
import { fonts, layout, usePalette } from '@/ui/theme';

type Mode = 'sign-in' | 'register';

const MIN_PASSWORD = 10; // the backend's RegisterSerializer minimum
const HANDLE_MAX = 30;
const toHandle = (text: string) => text.replace(/[^A-Za-z0-9_-]/g, '').slice(0, HANDLE_MAX);

/** Web `/login` and `/register` in one screen: sign in, or create an account on this server. */
export function SignInScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const repository = useRepository();
  const client = useQueryClient();
  const { server, disconnect } = useServer();

  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const signedIn = (viewer: Profile) => {
    client.setQueryData(appKeys.viewer, viewer);
    void client.invalidateQueries();
  };

  const signIn = useMutation({
    mutationFn: () => repository.signIn(email.trim(), password),
    onSuccess: signedIn,
  });

  const register = useMutation({
    mutationFn: async () => {
      const { emailVerificationRequired } = await repository.register({
        email: email.trim(),
        handle,
        displayName: displayName.trim() || handle,
        password,
      });
      return emailVerificationRequired ? null : repository.signIn(email.trim(), password);
    },
    onSuccess: (viewer) => {
      if (viewer) return signedIn(viewer);
      // The server wants the email verified first; the link arrives by email.
      setMode('sign-in');
      setPassword('');
      setNotice('Account created. Open the link we emailed you to verify your address, then sign in.');
    },
  });

  const switchMode = (next: Mode) => {
    setMode(next);
    setNotice(null);
    signIn.reset();
    register.reset();
  };

  const emailOk = email.includes('@');
  const isRegister = mode === 'register';
  const ready = isRegister ? emailOk && handle.length > 0 && password.length >= MIN_PASSWORD : emailOk && password.length > 0;
  const action = isRegister ? register : signIn;
  const submit = () => {
    if (ready && !action.isPending) action.mutate();
  };

  const serverName = server?.name ?? 'Elsewhere';
  const host = server ? displayHost(server.url) : null;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.root, { backgroundColor: p.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <Logo size={56} />
          <Text style={[styles.lead, styles.leadAfterLogo, { color: p.textSecondary }]}>
            {isRegister ? 'Create your account on ' : 'Sign in to '}
            <Text style={{ color: p.text }}>{serverName}</Text>
          </Text>
          {host ? (
            <View style={styles.serverRow}>
              <Text style={[styles.host, { color: p.textTertiary }]} numberOfLines={1}>
                {host}
              </Text>
              <Pressable onPress={disconnect} hitSlop={8} accessibilityRole="button">
                <Text style={[styles.link, { color: p.accentStrong }]}>Change server</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View style={styles.form}>
          {isRegister ? (
            <>
              <Field
                label="Name"
                value={displayName}
                onChangeText={setDisplayName}
                autoComplete="name"
                textContentType="name"
                returnKeyType="next"
              />
              <Field
                label="Handle"
                value={handle}
                onChangeText={(text) => setHandle(toHandle(text))}
                hint="Letters, numbers, - and _. This is your @name."
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username-new"
                textContentType="username"
                returnKeyType="next"
              />
            </>
          ) : null}
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            hint={isRegister ? `At least ${MIN_PASSWORD} characters.` : undefined}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            textContentType={isRegister ? 'newPassword' : 'password'}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          {notice ? <Text style={[styles.notice, { color: p.leaf }]}>{notice}</Text> : null}
          <ErrorNote error={action.error} />
          <Button
            label={isRegister ? 'Create account' : 'Sign in'}
            variant="primary"
            disabled={!ready}
            loading={action.isPending}
            onPress={submit}
          />
          <Pressable
            onPress={() => switchMode(isRegister ? 'sign-in' : 'register')}
            hitSlop={8}
            accessibilityRole="button"
            style={styles.switch}
          >
            <Text style={[styles.switchText, { color: p.textSecondary }]}>
              {isRegister ? 'Already have an account? ' : 'New here? '}
              <Text style={{ color: p.accentStrong, fontFamily: fonts.uiSemiBold }}>
                {isRegister ? 'Sign in' : 'Create an account'}
              </Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: layout.pageGutter + 8, justifyContent: 'space-between', gap: 32 },
  brand: { gap: 8 },
  lead: { fontFamily: fonts.text, fontSize: 17, lineHeight: 26 },
  leadAfterLogo: { marginTop: 16 },
  serverRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  host: { fontFamily: fonts.ui, fontSize: 13, flexShrink: 1 },
  link: { fontFamily: fonts.uiSemiBold, fontSize: 13 },
  form: { gap: 14 },
  notice: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 },
  switch: { alignSelf: 'center', paddingVertical: 6 },
  switchText: { fontFamily: fonts.ui, fontSize: 14 },
});
