import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { ContentNode, NodeId } from '@/core/content/types';
import { contentKeys } from '@/core/query/keys';
import { kitStyles, Page } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { AuthorLine } from './node-header';
import { ReplyBox } from './reply-box';
import { useThread } from './use-thread';
import { VoteControl } from './vote-control';

const INDENT = 14;

function Reply({ node, onReply }: { node: ContentNode; onReply: (n: ContentNode) => void }) {
  const p = usePalette();
  const level = Math.min(node.depth - 1, 5);
  return (
    <View style={[styles.reply, { marginLeft: level * INDENT, borderLeftColor: p.route }]}>
      <AuthorLine author={node.author} createdAt={node.createdAt} size={22} />
      <Text style={[kitStyles.body, { color: p.text }]}>{node.bodyText}</Text>
      <Pressable onPress={() => onReply(node)} hitSlop={6} accessibilityRole="button">
        <Text style={[styles.replyLink, { color: p.textTertiary }]}>Reply</Text>
      </Pressable>
    </View>
  );
}

/** A World discussion with its nested reply tree (web `/discussions/:id`). */
export function DiscussionScreen({ id }: { id: NodeId }) {
  const p = usePalette();
  const repository = useRepository();
  const client = useQueryClient();
  const { data, isPending, error, refetch } = useThread(id);
  const [parent, setParent] = useState<ContentNode | null>(null);
  const reply = useMutation({
    mutationFn: (body: string) => repository.replyToDiscussion(id, body, parent?.id ?? null),
    onSuccess: () => {
      setParent(null);
      return client.invalidateQueries({ queryKey: contentKeys.thread(id) });
    },
  });

  if (isPending) return <FeedLoading label="Loading discussion…" />;
  if (error || !data) return <Page><FeedMessage title="This discussion didn't load" body={error?.message} onRetry={() => void refetch()} /></Page>;
  const root = data.root;

  return (
    <Page>
      <Stack.Screen options={{ title: 'Discussion' }} />
      <View style={styles.head}>
        <VoteControl node={root} />
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={[styles.title, { color: p.text }]}>{root.title}</Text>
          <AuthorLine author={root.author} createdAt={root.createdAt} />
        </View>
      </View>
      {root.bodyText ? <Text style={[kitStyles.body, { color: p.text }]}>{root.bodyText}</Text> : null}
      <Text style={[styles.count, { color: p.textTertiary, borderBottomColor: p.border }]}>
        {data.children.length} {data.children.length === 1 ? 'reply' : 'replies'}
      </Text>
      <View style={{ gap: 18 }}>
        {data.children.map((n) => (
          <Reply key={n.id} node={n} onReply={setParent} />
        ))}
      </View>
      <ReplyBox
        label="Reply"
        placeholder="Add to the discussion"
        replyingTo={parent ? parent.author.displayName : null}
        onCancelReplyTo={() => setParent(null)}
        onSubmit={(body) => reply.mutateAsync(body)}
        pending={reply.isPending}
        error={reply.error}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: 14, alignItems: 'flex-start', paddingTop: 12 },
  title: { fontFamily: fonts.uiBold, fontSize: 21, lineHeight: 27, letterSpacing: -0.3 },
  count: { fontFamily: fonts.uiSemiBold, fontSize: 13, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  reply: { gap: 6, paddingLeft: 12, borderLeftWidth: 2 },
  replyLink: { fontFamily: fonts.uiSemiBold, fontSize: 12.5 },
});
