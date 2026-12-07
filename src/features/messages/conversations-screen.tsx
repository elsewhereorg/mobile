import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { conversationTitle } from '@/core/api/social-adapters';
import type { Conversation } from '@/core/content/social';
import { useViewerId } from '@/core/query/app-queries';
import { Avatar } from '@/ui/avatar';
import { IconButton, PageTitle, useTabTopInset } from '@/ui/kit';
import { fonts, layout, usePalette } from '@/ui/theme';
import { formatShortTime } from '../feed/format';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { chatHref, to } from '../navigation/links';
import { useConversations } from './use-conversations';

function ConversationRow({ conversation, viewerId }: { conversation: Conversation; viewerId: string | null }) {
  const p = usePalette();
  const others = conversation.participants.filter((x) => x.id !== viewerId);
  const face = others[0] ?? conversation.participants[0];
  const unread = conversation.unreadCount > 0;
  const last = conversation.lastMessage;
  const preview = last ? `${last.sender.id === viewerId ? 'You: ' : conversation.isGroup ? `${last.sender.displayName}: ` : ''}${last.body || 'Attachment'}` : 'No messages yet';
  return (
    <Pressable
      onPress={() => router.push(chatHref(conversation.id))}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: p.surfaceSoft }]}
    >
      {face ? <Avatar author={face} size={48} /> : null}
      <View style={styles.main}>
        <View style={styles.top}>
          <Text style={[styles.name, { color: p.text }, unread && { fontFamily: fonts.uiBold }]} numberOfLines={1}>
            {conversationTitle(conversation, viewerId)}
          </Text>
          <Text style={[styles.time, { color: unread ? p.coral : p.textTertiary }]}>{formatShortTime(conversation.updatedAt)}</Text>
        </View>
        <View style={styles.top}>
          <Text style={[styles.preview, { color: unread ? p.text : p.textTertiary }, unread && { fontFamily: fonts.uiSemiBold }]} numberOfLines={1}>
            {preview}
          </Text>
          {unread ? (
            <View style={[styles.badge, { backgroundColor: p.coral }]}>
              <Text style={[styles.badgeText, { color: p.background }]}>{conversation.unreadCount}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Web `/messages` list (`.mx-row`): 48px avatars, bold rows and coral time when unread. */
export function ConversationsScreen() {
  const p = usePalette();
  const top = useTabTopInset();
  const viewerId = useViewerId();
  const { data, isPending, error, refetch, isRefetching } = useConversations();

  return (
    <FlashList
      data={data ?? []}
      keyExtractor={(c) => c.id}
      renderItem={({ item }) => <ConversationRow conversation={item} viewerId={viewerId} />}
      style={{ backgroundColor: p.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: top, paddingHorizontal: layout.pageGutter - 12, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={p.textTertiary} />}
      ListHeaderComponent={
        <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
          <PageTitle
            title="Messages"
            right={<IconButton icon="edit" label="New message" onPress={() => router.push(to('/new-chat'))} />}
          />
        </View>
      }
      ListEmptyComponent={
        <View style={{ paddingHorizontal: 12 }}>
          {isPending ? (
            <FeedLoading label="Loading conversations…" />
          ) : error ? (
            <FeedMessage title="Messages didn't load" body={error.message} onRetry={() => void refetch()} />
          ) : (
            <FeedMessage title="No conversations yet" body="Start one with someone you follow." />
          )}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12 },
  main: { flex: 1, minWidth: 0, gap: 3 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontFamily: fonts.uiSemiBold, fontSize: 15.5 },
  time: { fontFamily: fonts.ui, fontSize: 12 },
  preview: { flex: 1, fontFamily: fonts.ui, fontSize: 14 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.uiBold, fontSize: 11 },
});
