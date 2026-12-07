import { FlashList, type ViewToken } from '@shopify/flash-list';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { memo, useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import type { ReelNode } from '@/core/content/types';
import { useNodeInteraction } from '@/core/query/interactions';
import { useNodeList } from '@/core/query/app-queries';
import { Avatar } from '@/ui/avatar';
import { Icon, type IconName } from '@/ui/icons';
import { fonts } from '@/ui/theme';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { formatCount } from '../feed/format';
import { profileHref, to } from '../navigation/links';

const VIEWABILITY = { itemVisiblePercentThreshold: 80 };
const WHITE = '#ffffff';

/** expo-video players are imperative native objects; set state through a plain function. */
function applyMuted(player: VideoPlayer, muted: boolean) {
  player.muted = muted;
}

function ReelVideo({ url, playing, muted }: { url: string; playing: boolean; muted: boolean }) {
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

function SideAction({ icon, label, color = WHITE, filled, onPress, a11y }: { icon: IconName; label?: string; color?: string; filled?: boolean; onPress: () => void; a11y: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={8} style={styles.side}>
      <Icon name={icon} size={30} color={color} filled={filled} strokeWidth={1.8} />
      {label !== undefined ? <Text style={styles.sideLabel}>{label}</Text> : null}
    </Pressable>
  );
}

interface ReelProps {
  node: ReelNode;
  height: number;
  active: boolean;
  canPlay: boolean;
  muted: boolean;
  onToggleMute: () => void;
  bottomInset: number;
}

const Reel = memo(function Reel({ node, height, active, canPlay, muted, onToggleMute, bottomInset }: ReelProps) {
  const { interact } = useNodeInteraction(node.id);
  const liked = node.viewerState.liked;
  const media = node.media[0];
  const burst = useSharedValue(0);

  const like = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!liked) interact({ type: 'like', value: true });
  }, [interact, liked]);

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      burst.value = withSequence(withTiming(1, { duration: 140 }), withTiming(1, { duration: 380 }), withTiming(0, { duration: 200 }));
      scheduleOnRN(like);
    });
  const singleTap = Gesture.Tap().onEnd(() => scheduleOnRN(onToggleMute));
  const taps = Gesture.Exclusive(doubleTap, singleTap);
  const burstStyle = useAnimatedStyle(() => ({ opacity: burst.value, transform: [{ scale: 0.6 + burst.value * 0.6 }] }));

  return (
    <View style={{ height, backgroundColor: '#000' }}>
      <GestureDetector gesture={taps}>
        <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={media?.altText ?? node.bodyText ?? 'Moment'} accessibilityHint="Double tap to like">
          {media?.type === 'video' ? (
            active ? (
              <ReelVideo url={media.url} playing={canPlay} muted={muted} />
            ) : media.posterUrl ? (
              <Image source={{ uri: media.posterUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : null
          ) : media ? (
            <Image source={{ uri: media.url }} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={node.id} transition={150} />
          ) : null}
          <Animated.View style={[styles.burst, burstStyle]} pointerEvents="none">
            <Icon name="heart" size={96} color="#ffb938" filled />
          </Animated.View>
        </View>
      </GestureDetector>
      <View style={[styles.scrim]} pointerEvents="none" />
      <View style={[styles.overlay, { paddingBottom: bottomInset + 18 }]} pointerEvents="box-none">
        <View style={styles.info} pointerEvents="box-none">
          <Pressable style={styles.author} onPress={() => router.push(profileHref(node.author.handle))}>
            <Avatar author={node.author} size={34} />
            <Text style={styles.name}>{node.author.displayName}</Text>
          </Pressable>
          {node.bodyText ? (
            <Text style={styles.caption} numberOfLines={3}>
              {node.bodyText}
            </Text>
          ) : null}
        </View>
        <View style={styles.actions}>
          <SideAction
            icon="heart"
            label={formatCount(node.metrics.likes)}
            color={liked ? '#ffb938' : WHITE}
            filled={liked}
            a11y={liked ? 'Unlike' : 'Like'}
            onPress={() => {
              if (!liked) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              interact({ type: 'like', value: !liked });
            }}
          />
          <SideAction
            icon="message-circle"
            label={formatCount(node.metrics.replies)}
            a11y="Comments"
            onPress={() => router.push(to(`/comments/${encodeURIComponent(node.id)}`))}
          />
          <SideAction
            icon="send"
            a11y="Share"
            onPress={() => void Share.share({ message: `${node.author.displayName} on Elsewhere: ${node.bodyText ?? ''}`.trim() })}
          />
          {media?.type === 'video' ? <SideAction icon={muted ? 'volume-x' : 'volume'} a11y={muted ? 'Unmute' : 'Mute'} onPress={onToggleMute} /> : null}
        </View>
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

/** Moments: one full-screen photo or video at a time, snapping vertically. */
export function MomentsScreen() {
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [muted, setMuted] = useState(true);
  const canPlay = useCanPlay();
  const { nodes, isPending, error, refetch, loadMore, refresh, isUserRefreshing } = useNodeList('moments', {}, (repo, cursor) => repo.getMoments(cursor));
  const reels = nodes.filter((n): n is ReelNode => n.kind === 'reel');
  const current = activeId ?? reels[0]?.id ?? null;

  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<ReelNode>[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.item) setActiveId(first.item.id);
  }, []);
  const toggleMute = useCallback(() => setMuted((m) => !m), []);

  return (
    <View style={styles.root} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {isPending ? (
        <View style={styles.center}>
          <FeedLoading label="Loading moments…" />
        </View>
      ) : error ? (
        <View style={[styles.center, { paddingHorizontal: 24 }]}>
          <FeedMessage title="Moments didn't load" body={error.message} onRetry={() => void refetch()} />
        </View>
      ) : height > 0 ? (
        <FlashList
          data={reels}
          keyExtractor={(n) => n.id}
          renderItem={({ item }) => (
            <Reel node={item} height={height} active={item.id === current} canPlay={canPlay} muted={muted} onToggleMute={toggleMute} bottomInset={insets.bottom + 56} />
          )}
          pagingEnabled
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={VIEWABILITY}
          onEndReached={loadMore}
          onEndReachedThreshold={2}
          refreshing={isUserRefreshing}
          onRefresh={refresh}
          ListEmptyComponent={
            <View style={[styles.center, { height }]}>
              <Text style={styles.emptyTitle}>No moments yet</Text>
              <Text style={styles.emptyBody}>Share the first one.</Text>
            </View>
          }
        />
      ) : null}
      <View style={[styles.top, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
        <Text style={styles.title} accessibilityRole="header">
          Moments
        </Text>
        <Pressable onPress={() => router.push(to('/new-moment'))} accessibilityRole="button" accessibilityLabel="New moment" style={styles.add} hitSlop={8}>
          <Icon name="plus" size={22} color={WHITE} strokeWidth={2.2} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 17 },
  title: { color: WHITE, fontFamily: fonts.brand, fontSize: 24, letterSpacing: -0.9, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  add: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(23,24,27,0.55)' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '45%', backgroundColor: 'rgba(0,0,0,0.28)' },
  overlay: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 17, gap: 16 },
  info: { flex: 1, gap: 8 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start' },
  name: { color: WHITE, fontFamily: fonts.uiBold, fontSize: 15 },
  caption: { color: WHITE, fontFamily: fonts.text, fontSize: 16, lineHeight: 23 },
  actions: { alignItems: 'center', gap: 18 },
  side: { alignItems: 'center', gap: 4 },
  sideLabel: { color: WHITE, fontFamily: fonts.uiSemiBold, fontSize: 12 },
  burst: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: WHITE, fontFamily: fonts.brand, fontSize: 21 },
  emptyBody: { color: '#b0b2b6', fontFamily: fonts.text, fontSize: 16 },
});
