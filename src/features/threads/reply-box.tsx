import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, ErrorNote, Field } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';

/** Inline composer at the end of a thread. */
export function ReplyBox({
  placeholder,
  label,
  replyingTo,
  onCancelReplyTo,
  onSubmit,
  pending,
  error,
}: {
  placeholder: string;
  label: string;
  replyingTo?: string | null;
  onCancelReplyTo?: () => void;
  onSubmit: (body: string) => Promise<unknown>;
  pending: boolean;
  error: unknown;
}) {
  const p = usePalette();
  const [body, setBody] = useState('');
  return (
    <View style={[styles.box, { borderTopColor: p.border }]}>
      {replyingTo ? (
        <Text style={[styles.to, { color: p.textTertiary }]}>
          Replying to {replyingTo} ·{' '}
          <Text style={{ color: p.accentStrong }} onPress={onCancelReplyTo}>
            cancel
          </Text>
        </Text>
      ) : null}
      <Field value={body} onChangeText={setBody} placeholder={placeholder} multiline style={{ minHeight: 80 }} />
      <ErrorNote error={error} />
      <Button
        label={label}
        variant="primary"
        disabled={!body.trim()}
        loading={pending}
        onPress={() => void onSubmit(body.trim()).then(() => setBody(''), () => {})}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth },
  to: { fontFamily: fonts.ui, fontSize: 13 },
});
