import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { ArticleComment } from '@/core/content/social';
import type { ArticleNode } from '@/core/content/types';
import { appKeys, useViewerId } from '@/core/query/app-queries';
import { Avatar } from '@/ui/avatar';
import { Button, ErrorNote, Field } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { MentionText } from '../feed/components/feed-card';
import { formatTimestamp } from '../feed/format';
import { profileHref } from '../navigation/links';

/** Comments under a published article: one level of replies, like the web reader. */
export function ArticleComments({ article }: { article: ArticleNode }) {
  const p = usePalette();
  const repository = useRepository();
  const client = useQueryClient();
  const viewerId = useViewerId();
  const key = appKeys.articleComments(article.id);
  const comments = useQuery({ queryKey: key, queryFn: () => repository.getArticleComments(article) });
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<ArticleComment | null>(null);

  const add = useMutation({
    mutationFn: () => repository.addArticleComment(article, body.trim(), replyTo?.id ?? null),
    onSuccess: (comment) => {
      client.setQueryData(key, (old: typeof comments.data) => (old ? { ...old, comments: [...old.comments, comment] } : old));
      setBody('');
      setReplyTo(null);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => repository.deleteArticleComment(article, id),
    onSuccess: (_, id) =>
      client.setQueryData(key, (old: typeof comments.data) => (old ? { ...old, comments: old.comments.filter((c) => c.id !== id && c.parentId !== id) } : old)),
  });

  if (comments.isPending) return null;
  const data = comments.data;
  if (!data) return <ErrorNote error={comments.error} />;
  if (!data.enabled && data.comments.length === 0) return null;

  const roots = data.comments.filter((c) => !c.parentId);
  const repliesTo = (id: string) => data.comments.filter((c) => c.parentId === id);
  const confirmDelete = (c: ArticleComment) =>
    Alert.alert('Delete this comment?', c.parentId ? undefined : 'Replies to it are deleted too.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(c.id) },
    ]);

  const row = (c: ArticleComment, nested: boolean) => (
    <View key={c.id} style={[styles.comment, nested && styles.nested]}>
      <Pressable onPress={() => router.push(profileHref(c.author.handle))} accessibilityRole="link">
        <Avatar author={c.author} size={nested ? 26 : 32} />
      </Pressable>
      <View style={styles.commentMain}>
        <Text style={[styles.meta, { color: p.textTertiary }]} numberOfLines={1}>
          <Text style={{ color: p.text, fontFamily: fonts.uiBold }}>{c.author.displayName || `@${c.author.handle}`}</Text> · {formatTimestamp(c.createdAt)}
        </Text>
        <Text style={[styles.body, { color: p.text }]}>
          <MentionText text={c.body} />
        </Text>
        <View style={styles.links}>
          {!nested && data.enabled && viewerId ? (
            <Text style={[styles.link, { color: p.textTertiary }]} onPress={() => setReplyTo(c)} accessibilityRole="button">
              Reply
            </Text>
          ) : null}
          {c.canDelete ? (
            <Text style={[styles.link, { color: p.textTertiary }]} onPress={() => confirmDelete(c)} accessibilityRole="button">
              Delete
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );

  return (
    <View style={[styles.wrap, { borderTopColor: p.border }]}>
      <Text style={[styles.heading, { color: p.text }]}>
        {data.comments.length ? `${data.comments.length} ${data.comments.length === 1 ? 'comment' : 'comments'}` : 'Comments'}
      </Text>
      {roots.map((c) => (
        <View key={c.id}>
          {row(c, false)}
          {repliesTo(c.id).map((r) => row(r, true))}
        </View>
      ))}
      {data.enabled && viewerId ? (
        <View style={styles.form}>
          {replyTo ? (
            <Text style={[styles.replying, { color: p.textTertiary }]}>
              Replying to @{replyTo.author.handle} ·{' '}
              <Text style={{ color: p.text }} onPress={() => setReplyTo(null)} accessibilityRole="button">
                Cancel
              </Text>
            </Text>
          ) : null}
          <Field value={body} onChangeText={setBody} placeholder={replyTo ? 'Write a reply' : 'Add a comment'} multiline maxLength={3000} accessibilityLabel="Comment" />
          <Button small variant="primary" label={replyTo ? 'Reply' : 'Comment'} disabled={!body.trim()} loading={add.isPending} onPress={() => add.mutate()} style={{ alignSelf: 'flex-end' }} />
          <ErrorNote error={add.error ?? remove.error} />
        </View>
      ) : !data.enabled ? (
        <Text style={[styles.replying, { color: p.textTertiary }]}>Comments are closed.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 20, marginTop: 4 },
  heading: { fontFamily: fonts.uiBold, fontSize: 17, letterSpacing: -0.2 },
  comment: { flexDirection: 'row', gap: 11, paddingVertical: 6 },
  nested: { marginLeft: 42 },
  commentMain: { flex: 1, minWidth: 0, gap: 3 },
  meta: { fontFamily: fonts.ui, fontSize: 12.5 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24 },
  links: { flexDirection: 'row', gap: 16, paddingTop: 2 },
  link: { fontFamily: fonts.uiSemiBold, fontSize: 12.5 },
  form: { gap: 8, paddingTop: 4 },
  replying: { fontFamily: fonts.ui, fontSize: 13 },
});
