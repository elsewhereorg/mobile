import { useMutation } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { ReportReason, ReportTarget } from '@/core/content/social';
import { Button, Chip, ErrorNote, Field, Page, SheetAction } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';

const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'hate', label: 'Hate or discrimination' },
  { value: 'violence', label: 'Violence or threats' },
  { value: 'illegal', label: 'Illegal content' },
  { value: 'other', label: 'Something else' },
];
const TARGETS: readonly ReportTarget[] = ['post', 'profile', 'moment', 'discussion', 'question', 'article', 'message'];

/** Report an account or one piece of content to the moderators (`POST /reports/`). */
export function ReportScreen() {
  const p = usePalette();
  const repository = useRepository();
  const params = useLocalSearchParams<{ type?: string; id?: string; name?: string }>();
  const type = TARGETS.find((t) => t === params.type);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const send = useMutation({
    mutationFn: () => repository.report({ targetType: type as ReportTarget, targetId: params.id ?? '', reason: reason as ReportReason, details: details.trim() }),
    onSuccess: () => {
      router.back();
      Alert.alert('Report sent', 'Thank you. A moderator will review it, and you will get a notification when they decide.');
    },
  });
  const ready = Boolean(type && params.id && reason) && (reason !== 'other' || details.trim().length > 0);

  return (
    <Page style={{ gap: 18 }}>
      <Stack.Screen
        options={{
          title: 'Report',
          headerRight: () => <Button small variant="danger" label="Send" disabled={!ready} loading={send.isPending} onPress={() => send.mutate()} />,
        }}
      />
      <Text style={[styles.lead, { color: p.textSecondary }]}>
        What is wrong with {params.name ?? 'this'}? Reports are private: the person is not told who sent one.
      </Text>
      <View style={styles.reasons}>
        {REASONS.map((r) => (
          <Chip key={r.value} label={r.label} selected={reason === r.value} onPress={() => setReason(r.value)} />
        ))}
      </View>
      <Field
        label={reason === 'other' ? 'What happened' : 'Anything else moderators should know (optional)'}
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={2000}
        placeholder="Links, context, what you saw"
      />
      <SheetAction variant="danger" label="Send" disabled={!ready} loading={send.isPending} onPress={() => send.mutate()} />
      <ErrorNote error={send.error} />
    </Page>
  );
}

const styles = StyleSheet.create({
  lead: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, paddingTop: 6 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
