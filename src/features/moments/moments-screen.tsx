import { FlashList, type ViewToken } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { imageFade } from '@/ui/motion';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { memo, useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { MediaAsset, ReelNode } from '@/core/content/types';
import { useNodeList } from '@/core/query/app-queries';
import { useNodeInteraction } from '@/core/query/interactions';
import { Avatar } from '@/ui/avatar';
import { Icon, type IconName } from '@/ui/icons';
import { IconButton, PageTitle, useTabTopInset } from '@/ui/kit';
import { fonts, layout, usePalette } from '@/ui/theme';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { formatAgo, formatCount } from '../feed/format';
import { profileHref, to } from '../navigation/links';

const VIEWABILITY = { itemVisiblePercentThreshold: 60 };
const LIKED = '#ffb938';

/** Instagram's bounds: no taller than 4:5, no wider than 1.91:1. Square when unknown. */
function aspectOf(asset: MediaAsset | undefined): number {
  if (!asset?.width || !asset.height) return 1;
  return Math.min(1.91, Math.max(0.8, asset.width / asset.height));
}

/** "2h" → "2h ago"; dates stay as they are. */
function timeAgo(iso: string): string {
  const short = formatAgo(iso);
  return /^\d+[mhd]$/.test(short) ? `${short} ago` : short;
}

/** expo-video players are imperative native objects; set state through a plain function. */
function applyMuted(player: VideoPlayer, muted: boolean) {
  player.muted = muted;
}

function MomentVideo({ url, playing, muted }: { url: string; playing: boolean; muted: boolean }) {
  const player = useVideoPlayer(url, (pl) => {
    pl.loop = true;
    pl.audioMixingMode = 'mixWithOthers';
  });
  useEffect(() => {
    applyMuted(player, muted);
  }, [player, muted]);
  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} allowsPictureInPicture={false} />;
}

/** One page of a moment: a photo, or a video that plays only while its post is on screen. */
function MediaPage({
  asset,
  width,
  height,
  playing,
  muted,
  index,
  count,
}: {
  asset: MediaAsset;
  width: number;
  height: number;
  playing: boolean;
  muted: boolean;
  index: number;
  count: number;
}) {
  const p = usePalette();
  const label = asset.altText ?? (count > 1 ? `Moment, ${index + 1} of ${count}` : 'Moment');
  if (asset.type === 'video') {
    return (
      <View style={{ width, height, backgroundColor: p.surfaceRaised }} accessibilityLabel={label}>
        {asset.posterUrl ? <Image transition={imageFade} source={asset.posterUrl} recyclingKey={asset.posterUrl} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        {playing ? <MomentVideo url={asset.url} playing muted={muted} /> : null}
        <View style={styles.muteBadge} pointerEvents="none">
          <Icon name={muted ? 'volume-x' : 'volume'} size={14} color="#ffffff" strokeWidth={2.2} />
        </View>
      </View>
    );
  }
  return (
    <Image
      source={asset.url}
      recyclingKey={asset.url}
      placeholder={asset.blurhash ? { blurhash: asset.blurhash } : undefined}
      style={{ width, height, backgroundColor: p.surfaceRaised }}
      contentFit="cover"
      transition={imageFade}
      accessibilityLabel={label}
    />
  );
}

function ActionIcon({ icon, label, onPress, color, filled }: { icon: IconName; label: string; onPress: () => void; color: string; filled?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={styles.action}>
      <Icon name={icon} size={25} color={color} filled={filled} strokeWidth={1.9} />
    </Pressable>
  );
}

interface MomentPostProps {
  node: ReelNode;
  active: boolean;
  muted: boolean;
  onToggleMute: () => void;
}

/** An Instagram-style feed post: author row, edge-to-edge media, actions, likes, caption, comments. */
const MomentPost = memo(function MomentPost({ node, active, muted, onToggleMute }: MomentPostProps) {
  const p = usePalette();
  const { width } = useWindowDimensions();
  const { interact } = useNodeInteraction(node.id);
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const burst = useSharedValue(0);

  const liked = node.viewerState.liked;
  const media = node.media;
  const height = width / aspectOf(media[0]);
  const hasVideo = media.some((m) => m.type === 'video');
  const likes = node.metrics.likes;
  const comments = node.metrics.replies;
  const openComments = () => router.push(to(`/comments/${encodeURIComponent(node.id)}`));
  const openAuthor = () => router.push(profileHref(node.author.handle));

  const likeOnce = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!liked) interact({ type: 'like', value: true });
  }, [interact, liked]);

  const toggleLike = () => {
    if (!liked) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    interact({ type: 'like', value: !liked });
  };

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      burst.value = withSequence(withTiming(1, { duration: 140 }), withTiming(1, { duration: 380 }), withTiming(0, { duration: 200 }));
      scheduleOnRN(likeOnce);
    });
  const singleTap = Gesture.Tap().onEnd(() => {
    if (hasVideo) scheduleOnRN(onToggleMute);
  });
  const taps = Gesture.Exclusive(doubleTap, singleTap);
  const burstStyle = useAnimatedStyle(() => ({ opacity: burst.value, transform: [{ scale: 0.6 + burst.value * 0.6 }] }));

  const onPageEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / width));
  const pageView = (asset: MediaAsset, i: number) => (
    <MediaPage key={`${asset.url}:${i}`} asset={asset} width={width} height={height} playing={active && i === page} muted={muted} index={i} count={media.length} />
  );

  return (
    <View style={styles.post}>
      <View style={styles.header}>
        <Pressable onPress={openAuthor} style={styles.author} accessibilityRole="link" accessibilityLabel={`${node.author.displayName}, @${node.author.handle}`}>
          <Avatar author={node.author} size={32} />
          <View style={styles.authorText}>
            <Text style={[styles.name, { color: p.text }]} numberOfLines={1}>
              {node.author.displayName}
            </Text>
            <Text style={[styles.handle, { color: p.textTertiary }]} numberOfLines={1}>
              @{node.author.handle}
            </Text>
          </View>
        </Pressable>
      </View>

      {media.length > 0 ? (
        <GestureDetector gesture={taps}>
          <View style={{ width, height }} accessibilityHint="Double tap to like">
            {media.length === 1 ? (
              media.slice(0, 1).map(pageView)
            ) : (
              <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onPageEnd} directionalLockEnabled nestedScrollEnabled>
                {media.map(pageView)}
              </ScrollView>
            )}
            {media.length > 1 ? (
              <View style={styles.counter} pointerEvents="none">
                <Text style={styles.counterText}>
                  {page + 1}/{media.length}
                </Text>
              </View>
            ) : null}
            <Animated.View style={[styles.burst, burstStyle]} pointerEvents="none">
              <Icon name="heart" size={96} color={LIKED} filled />
            </Animated.View>
          </View>
        </GestureDetector>
      ) : null}

      <View style={styles.actions}>
        <View style={styles.actionGroup}>
          <ActionIcon icon="heart" label={liked ? 'Unlike' : 'Like'} onPress={toggleLike} color={liked ? LIKED : p.text} filled={liked} />
          <ActionIcon icon="message-circle" label="Comments" onPress={openComments} color={p.text} />
          <ActionIcon
            icon="send"
            label="Share"
            onPress={() => void Share.share({ message: `${node.author.displayName} on Elsewhere: ${node.bodyText ?? ''}`.trim() })}
            color={p.text}
          />
        </View>
        {media.length > 1 ? (
          <View style={styles.dots} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {media.map((m, i) => (
              <View key={`${m.url}:${i}`} style={[styles.dot, { backgroundColor: i === page ? p.accentStrong : p.borderStrong }]} />
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.meta}>
        {likes > 0 ? (
          <Text style={[styles.likes, { color: p.text }]}>
            {formatCount(likes)} {likes === 1 ? 'like' : 'likes'}
          </Text>
        ) : null}
        {node.bodyText ? (
          <Text style={[styles.caption, { color: p.text }]} numberOfLines={expanded ? undefined : 2} onPress={() => setExpanded(true)}>
            <Text style={styles.captionName} onPress={openAuthor}>
              {node.author.handle}
            </Text>{' '}
            {node.bodyText}
          </Text>
        ) : null}
        <Pressable onPress={openComments} accessibilityRole="button" hitSlop={4}>
          <Text style={[styles.secondary, { color: p.textTertiary }]}>
            {comments > 0 ? (comments === 1 ? 'View 1 comment' : `View all ${formatCount(comments)} comments`) : 'Add a comment…'}
          </Text>
        </Pressable>
        <Text style={[styles.time, { color: p.textTertiary }]}>{timeAgo(node.createdAt)}</Text>
      </View>
    </View>
  );
});

/** Play only while this tab is focused and the app is in the foreground. */
function useCanPlay(): boolean {
  const [focused, setFocused] = useState(false);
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

/** Moments as a scrolling photo and video feed (Instagram's home feed, not Reels). */
export function MomentsScreen() {
  const p = usePalette();
  const top = useTabTopInset();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [muted, setMuted] = useState(true);
  const canPlay = useCanPlay();
  const { nodes, isPending, error, refetch, loadMore, refresh, isUserRefreshing } = useNodeList('moments', {}, (repo, cursor) => repo.getMoments(cursor));
  const moments = nodes.filter((n): n is ReelNode => n.kind === 'reel');
  const current = activeId ?? moments[0]?.id ?? null;

  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<ReelNode>[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    setActiveId(first?.item ? first.item.id : null);
  }, []);
  const toggleMute = useCallback(() => setMuted((m) => !m), []);

  return (
    <FlashList
      data={moments}
      keyExtractor={(n) => n.id}
      renderItem={({ item }) => <MomentPost node={item} active={canPlay && item.id === current} muted={muted} onToggleMute={toggleMute} />}
      extraData={{ current, canPlay, muted }}
      style={{ backgroundColor: p.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: top, paddingBottom: 32 }}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={VIEWABILITY}
      onEndReached={loadMore}
      onEndReachedThreshold={1.5}
      refreshControl={<RefreshControl refreshing={isUserRefreshing} onRefresh={refresh} tintColor={p.textTertiary} />}
      ListHeaderComponent={
        <View style={styles.titleWrap}>
          <PageTitle title="Moments" right={<IconButton icon="plus" label="New moment" onPress={() => router.push(to('/new-moment'))} />} />
        </View>
      }
      ListEmptyComponent={
        <View style={styles.titleWrap}>
          {isPending ? (
            <FeedLoading label="Loading moments…" />
          ) : error ? (
            <FeedMessage title="Moments didn't load" body={error.message} onRetry={() => void refetch()} />
          ) : (
            <FeedMessage title="No moments yet" body="Share the first one." />
          )}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  titleWrap: { paddingHorizontal: layout.pageGutter, paddingBottom: 8 },
  post: { paddingBottom: 18 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  authorText: { flexShrink: 1 },
  name: { fontFamily: fonts.uiSemiBold, fontSize: 14 },
  handle: { fontFamily: fonts.ui, fontSize: 12 },
  counter: { position: 'absolute', top: 12, right: 12, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, backgroundColor: 'rgba(23,24,27,0.72)' },
  counterText: { color: '#ffffff', fontFamily: fonts.uiMedium, fontSize: 12 },
  muteBadge: { position: 'absolute', right: 12, bottom: 12, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(23,24,27,0.72)' },
  burst: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingTop: 6 },
  actionGroup: { flexDirection: 'row', alignItems: 'center' },
  action: { padding: 6 },
  dots: { position: 'absolute', left: 0, right: 0, top: 6, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  meta: { paddingHorizontal: 14, gap: 4 },
  likes: { fontFamily: fonts.uiSemiBold, fontSize: 14 },
  caption: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 },
  captionName: { fontFamily: fonts.uiSemiBold },
  secondary: { fontFamily: fonts.ui, fontSize: 14 },
  time: { fontFamily: fonts.ui, fontSize: 11, marginTop: 2 },
});
