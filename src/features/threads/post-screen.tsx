import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { NodeId } from '@/core/content/types';
import { appKeys } from '@/core/query/app-queries';
import { contentKeys } from '@/core/query/keys';
import { Button, Page } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { FeedItem } from '../feed/components/cards';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { to } from '../navigation/links';

/** A post and its replies (web `/posts/:id`). */
export function PostScreen({ id }: { id: NodeId }) {
  const p = usePalette();
  const repository = useRepository();
  const post = useQuery({ queryKey: contentKeys.node(id), queryFn: ({ signal }) => repository.getNode(id, signal) });
  const replies = useQuery({
    queryKey: appKeys.replies(id),
    queryFn: async () => ({ root: await repository.getNode(id), children: await repository.getPostReplies(id) }),
  });

  if (post.isPending) return <FeedLoading label="Loading post…" />;
  if (post.error || !post.data) return <Page><FeedMessage title="This post didn't load" body={post.error?.message} onRetry={() => void post.refetch()} /></Page>;

  return (
    <Page style={{ gap: 0 }}>
      <Stack.Screen options={{ title: 'Post' }} />
      <FeedItem node={post.data} />
      <View style={[styles.bar, { borderColor: p.border }]}>
        <Text style={[styles.count, { color: p.textTertiary }]}>Replies</Text>
        <Button
          small
          icon="reply"
          label="Reply"
          onPress={() => router.push(to(`/compose?replyTo=${encodeURIComponent(id)}&replyName=${encodeURIComponent(post.data.author.handle)}`))}
        />
      </View>
      {replies.isPending ? <ActivityIndicator color={p.textTertiary} style={{ marginTop: 16 }} /> : null}
      {replies.data?.children.length === 0 ? <Text style={[styles.empty, { color: p.textTertiary }]}>No replies yet.</Text> : null}
      {(replies.data?.children ?? []).map((n) => (
        <View key={n.id} style={[styles.reply, { borderBottomColor: p.border }]}>
          <FeedItem node={n} />
        </View>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  count: { fontFamily: fonts.uiSemiBold, fontSize: 13 },
  empty: { fontFamily: fonts.ui, fontSize: 14, paddingVertical: 20 },
  reply: { borderBottomWidth: StyleSheet.hairlineWidth },
});
