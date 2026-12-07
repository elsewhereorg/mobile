import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View, useColorScheme } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { NodeId, Visibility } from '@/core/content/types';
import { useViewer } from '@/core/query/app-queries';
import { findCachedNode } from '@/core/query/node-cache';
import { QuotedPost } from '../feed/components/cards';
import { Avatar } from '@/ui/avatar';
import { Button, Chip, ErrorNote, Page, SheetAction } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { KindSwitch } from './kind-switch';
import { usePublish } from './use-publish';

const LIMIT = 5000;
const VISIBILITY: { value: Visibility; label: string }[] = [
  { value: 'public', label: 'Everyone' },
  { value: 'followers', label: 'Followers' },
  { value: 'private', label: 'Only me' },
];

/** Web `.composer` on Home: what would you like to share? Also used to reply to a post. */
export function ComposePostScreen() {
  const p = usePalette();
  const scheme = useColorScheme();
  const { replyTo, replyName, quote } = useLocalSearchParams<{ replyTo?: string; replyName?: string; quote?: string }>();
  const repository = useRepository();
  const client = useQueryClient();
  const quoteId = quote?.startsWith('post:') ? (quote as NodeId) : null;
  const [quoted] = useState(() => {
    const node = quoteId ? findCachedNode(client, quoteId) : undefined;
    return node?.kind === 'post' ? node : null;
  });
  const viewer = useViewer().data;
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const publish = usePublish(() =>
    repository.createPost({ body: body.trim(), visibility: quoteId ? 'public' : visibility, replyTo: (replyTo as NodeId | undefined) ?? null, quoteOf: quoteId }),
  );
  const remaining = LIMIT - body.length;
  const ready = body.trim().length > 0 && remaining >= 0;

  return (
    <Page>
      <Stack.Screen
        options={{
          title: replyTo ? 'Reply' : quoteId ? 'Quote' : 'New post',
          headerRight: () => (
            <Button small variant="primary" label={replyTo ? 'Reply' : 'Post'} disabled={!ready} loading={publish.isPending} onPress={() => publish.mutate(undefined)} />
          ),
        }}
      />
      {replyTo || quoteId ? null : <KindSwitch current="post" />}
      {replyName ? <Text style={[styles.replying, { color: p.textTertiary }]}>Replying to @{replyName}</Text> : null}
      <View style={styles.editor}>
        {viewer ? <Avatar author={viewer} /> : null}
        <TextInput
          value={body}
          onChangeText={setBody}
          placeholder={replyTo ? 'Write your reply' : quoteId ? 'Add your thoughts' : 'What would you like to share?'}
          placeholderTextColor={p.textTertiary}
          selectionColor={p.accentStrong}
          keyboardAppearance={scheme === 'light' ? 'light' : 'dark'}
          multiline
          autoFocus
          style={[styles.input, { color: p.text }]}
          accessibilityLabel="Post text"
        />
      </View>
      {quoted ? (
        <View style={styles.quoted}>
          <QuotedPost quoted={quoted} />
        </View>
      ) : null}
      <View style={styles.footer}>
        {replyTo || quoteId ? null : (
          <View style={styles.chips}>
            {VISIBILITY.map((v) => (
              <Chip key={v.value} label={v.label} selected={visibility === v.value} onPress={() => setVisibility(v.value)} />
            ))}
          </View>
        )}
        <Text style={[styles.count, { color: remaining < 0 ? p.danger : p.textTertiary }]}>{remaining < 200 ? remaining : ''}</Text>
      </View>
      <SheetAction variant="primary" label={replyTo ? 'Reply' : 'Post'} disabled={!ready} loading={publish.isPending} onPress={() => publish.mutate(undefined)} />
      <ErrorNote error={publish.error} />
    </Page>
  );
}

const styles = StyleSheet.create({
  editor: { flexDirection: 'row', gap: 13, paddingTop: 6 },
  input: { flex: 1, minHeight: 140, fontFamily: fonts.text, fontSize: 18, lineHeight: 27, textAlignVertical: 'top', paddingTop: 6 },
  quoted: { marginLeft: 50 },
  replying: { fontFamily: fonts.ui, fontSize: 13, paddingTop: 8 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', flex: 1 },
  count: { fontFamily: fonts.ui, fontSize: 12 },
});
