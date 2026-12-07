import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { Comment } from '@/core/content/social';
import type { NodeId } from '@/core/content/types';
import { updateNodeEverywhere } from '@/core/query/node-cache';
import { appKeys } from '@/core/query/app-queries';
import { Avatar } from '@/ui/avatar';
import { Button, ErrorNote, Field, Page } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { formatAgo } from '../feed/format';

/** Moment comments in a native sheet. */
export function CommentsScreen({ reelId }: { reelId: NodeId }) {
  const p = usePalette();
  const repository = useRepository();
  const client = useQueryClient();
  const [body, setBody] = useState('');
  const comments = useQuery({ queryKey: appKeys.comments(reelId), queryFn: () => repository.getComments(reelId) });
  const add = useMutation({
    mutationFn: () => repository.addComment(reelId, body.trim()),
    onSuccess: (comment) => {
      setBody('');
      client.setQueryData<Comment[]>(appKeys.comments(reelId), (list) => [...(list ?? []), comment]);
      updateNodeEverywhere(client, reelId, (n) => ({ ...n, metrics: { ...n.metrics, replies: n.metrics.replies + 1 } }));
    },
  });

  return (
    <Page>
      {comments.isPending ? <ActivityIndicator color={p.textTertiary} style={{ marginTop: 20 }} /> : null}
      <ErrorNote error={comments.error} />
      {comments.data?.length === 0 ? <Text style={[styles.empty, { color: p.textTertiary }]}>No comments yet. Say something nice.</Text> : null}
      {(comments.data ?? []).map((c) => (
        <View key={c.id} style={styles.comment}>
          <Avatar author={c.author} size={32} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.meta, { color: p.textTertiary }]}>
              <Text style={{ color: p.text, fontFamily: fonts.uiBold }}>{c.author.displayName}</Text> · {formatAgo(c.createdAt)}
            </Text>
            <Text style={[styles.body, { color: p.text }]}>{c.body}</Text>
          </View>
        </View>
      ))}
      <Field value={body} onChangeText={setBody} placeholder="Add a comment" maxLength={1000} multiline style={{ minHeight: 60 }} />
      <ErrorNote error={add.error} />
      <Button label="Comment" variant="primary" disabled={!body.trim()} loading={add.isPending} onPress={() => add.mutate()} />
    </Page>
  );
}

const styles = StyleSheet.create({
  comment: { flexDirection: 'row', gap: 10 },
  meta: { fontFamily: fonts.ui, fontSize: 13 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 23 },
  empty: { fontFamily: fonts.ui, fontSize: 14, paddingTop: 16 },
});
