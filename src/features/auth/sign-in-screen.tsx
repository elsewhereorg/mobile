import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { config } from '@/core/config';
import { useRepository } from '@/core/api/repository-context';
import { appKeys } from '@/core/query/app-queries';
import { Button, ErrorNote, Field } from '@/ui/kit';
import { fonts, layout, usePalette } from '@/ui/theme';

/** Web `/login`: brand mark, email + password, one primary action. */
export function SignInScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const repository = useRepository();
  const client = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const signIn = useMutation({
    mutationFn: () => repository.signIn(email.trim(), password),
    onSuccess: (viewer) => {
      client.setQueryData(appKeys.viewer, viewer);
      void client.invalidateQueries();
    },
  });
  const ready = email.includes('@') && password.length > 0;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, { backgroundColor: p.background, paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]}
    >
      <View style={styles.brand}>
        <Text style={[styles.wordmark, { color: p.text }]}>Elsewhere</Text>
        <Text style={[styles.lead, { color: p.textSecondary }]}>Sign in to {config.apiUrl.replace(/^https?:\/\//, '')}</Text>
      </View>
      <View style={styles.form}>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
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
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => ready && signIn.mutate()}
        />
        <ErrorNote error={signIn.error} />
        <Button label="Sign in" variant="primary" disabled={!ready} loading={signIn.isPending} onPress={() => signIn.mutate()} />
        <Text style={[styles.note, { color: p.textTertiary }]}>
          Create an account or reset your password on the web app; the same account works here.
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: layout.pageGutter + 8, justifyContent: 'space-between' },
  brand: { gap: 8 },
  wordmark: { fontFamily: fonts.brand, fontSize: 44, letterSpacing: -2 },
  lead: { fontFamily: fonts.text, fontSize: 17, lineHeight: 26 },
  form: { gap: 14 },
  note: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
