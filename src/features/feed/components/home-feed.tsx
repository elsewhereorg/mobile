import { FlashList, type ViewToken } from '@shopify/flash-list';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Timeline } from '@/core/api/repository';
import type { ContentNode, NodeId } from '@/core/content/types';
import { layout, usePalette } from '@/ui/theme';
import { ActiveMediaContext } from '../active-media';
import { getFeedItemType } from '../item-types';
import { useHomeFeed } from '../use-home-feed';
import { FeedItem } from './cards';
import { FeedHeader } from './feed-header';
import { FeedLoading, FeedMessage } from './feed-states';

const IOS = Platform.OS === 'ios';

/** A video plays once 60% of its card is on screen for 150ms. */
const VIEWABILITY = { itemVisiblePercentThreshold: 60, minimumViewTime: 150 };

const hasVideo = (node: ContentNode) => node.media.some((m) => m.type === 'video');

/** Play only while the screen is focused and the app is in the foreground. */
function useCanPlayMedia(): boolean {
  const [focused, setFocused] = useState(true);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => sub.remove();
  }, []);
  return focused && foreground;
}

export function HomeFeed() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const [timeline, setTimeline] = useState<Timeline>('for-you');
  const feed = useHomeFeed(timeline);
  const canPlay = useCanPlayMedia();

  // The first sufficiently visible video item becomes the single active player.
  const [visibleVideoId, setVisibleVideoId] = useState<NodeId | null>(null);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<ContentNode>[] }) => {
    const first = viewableItems.find((t) => t.isViewable && t.item && hasVideo(t.item));
    setVisibleVideoId(first?.item?.id ?? null);
  }, []);

  const header = <FeedHeader timeline={timeline} onChange={setTimeline} />;

  const empty = feed.isPending ? (
    <FeedLoading />
  ) : feed.isError ? (
    <FeedMessage title="Couldn’t load your feed" body={feed.error.message} onRetry={() => void feed.refetch()} />
  ) : timeline === 'following' ? (
    <FeedMessage title="Your timeline is quiet" body="Follow people to see their posts here." />
  ) : (
    <FeedMessage title="No posts yet" body="Be the first to share something." />
  );

  return (
    <ActiveMediaContext.Provider value={canPlay ? visibleVideoId : null}>
      <View style={[styles.screen, { backgroundColor: p.background }]}>
        <FlashList
          data={feed.nodes}
          keyExtractor={(n) => n.feedKey ?? n.id}
          getItemType={getFeedItemType}
          renderItem={({ item }) => <FeedItem node={item} />}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          ListFooterComponent={
            feed.isFetchingNextPage ? <ActivityIndicator style={styles.footer} color={p.textTertiary} /> : null
          }
          onEndReached={feed.loadMore}
          onEndReachedThreshold={0.6}
          refreshing={feed.isUserRefreshing}
          onRefresh={feed.refresh}
          progressViewOffset={IOS ? undefined : insets.top}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={VIEWABILITY}
          // iOS: UIKit insets the scroll view for the status bar and the native tab bar.
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            paddingTop: IOS ? 0 : insets.top,
            paddingHorizontal: layout.pageGutter,
            paddingBottom: (IOS ? 0 : insets.bottom) + 24,
          }}
        />
      </View>
    </ActiveMediaContext.Provider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  footer: { paddingVertical: 24 },
});
