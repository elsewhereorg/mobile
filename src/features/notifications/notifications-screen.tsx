import { FlashList } from '@shopify/flash-list';
import { router, Stack } from 'expo-router';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import type { AppNotification } from '@/core/content/social';
import { Avatar } from '@/ui/avatar';
import { Icon } from '@/ui/icons';
import { fonts, layout, usePalette } from '@/ui/theme';
import { formatAgo } from '../feed/format';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { notificationHref } from './notification-links';
import { useMarkNotificationsRead, useNotifications, useUnreadNotificationCount } from './use-notifications';

function NotificationRow({ item, onOpen }: { item: AppNotification; onOpen: (item: AppNotification) => void }) {
  const p = usePalette();
  const unread = !item.readAt;
  return (
    <Pressable
      onPress={() => onOpen(item)}
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${item.message}, ${formatAgo(item.createdAt)}`}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: p.surfaceSoft }]}
    >
      {item.actor ? (
        <Avatar author={item.actor} size={40} />
      ) : (
        <View style={[styles.systemIcon, { backgroundColor: p.surfaceRaised }]}>
          <Icon name="bell" size={20} color={p.textSecondary} />
        </View>
      )}
      <View style={styles.main}>
        <Text style={[styles.message, { color: unread ? p.text : p.textSecondary }, unread && { fontFamily: fonts.uiSemiBold }]} numberOfLines={3}>
          {item.message}
        </Text>
        <Text style={[styles.time, { color: unread ? p.coral : p.textTertiary }]}>{formatAgo(item.createdAt)}</Text>
      </View>
      {unread ? <View style={[styles.dot, { backgroundColor: p.coral }]} /> : null}
    </Pressable>
  );
}

/** The web notifications inbox: newest first, unread rows bold with a coral dot. */
export function NotificationsScreen() {
  const p = usePalette();
  const { items, isPending, error, refetch, isRefetching, hasNextPage, isFetchingNextPage, fetchNextPage } = useNotifications();
  const unread = useUnreadNotificationCount();
  const markRead = useMarkNotificationsRead();

  const open = (item: AppNotification) => {
    if (!item.readAt) markRead.mutate(item.id);
    const href = notificationHref({ ...item, actorHandle: item.actor?.handle });
    if (href) router.push(href);
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () =>
            unread > 0 ? (
              <Pressable onPress={() => markRead.mutate(null)} accessibilityRole="button" hitSlop={8}>
                <Text style={[styles.markAll, { color: p.accentStrong }]}>Mark all read</Text>
              </Pressable>
            ) : null,
        }}
      />
      <FlashList
        data={items}
        keyExtractor={(n) => n.id}
        renderItem={({ item }) => <NotificationRow item={item} onOpen={open} />}
        style={{ backgroundColor: p.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: layout.pageGutter - 12, paddingTop: 8, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={isRefetching && !isFetchingNextPage} onRefresh={() => void refetch()} tintColor={p.textTertiary} />}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
        }}
        ListFooterComponent={isFetchingNextPage ? <FeedLoading label="Loading more…" /> : null}
        ListEmptyComponent={
          <View style={{ paddingHorizontal: 12 }}>
            {isPending ? (
              <FeedLoading label="Loading notifications…" />
            ) : error ? (
              <FeedMessage title="Notifications didn't load" body={error.message} onRetry={() => void refetch()} />
            ) : (
              <FeedMessage title="Nothing new" body="Likes, replies, follows and messages will show up here." />
            )}
          </View>
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12 },
  systemIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, minWidth: 0, gap: 3 },
  message: { fontFamily: fonts.ui, fontSize: 14.5, lineHeight: 20 },
  time: { fontFamily: fonts.ui, fontSize: 12 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  markAll: { fontFamily: fonts.uiSemiBold, fontSize: 14 },
});
