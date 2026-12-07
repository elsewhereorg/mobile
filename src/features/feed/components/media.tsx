import { Image } from 'expo-image';
import { imageFade } from '@/ui/motion';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import Svg, { Path } from 'react-native-svg';
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import type { MediaAsset } from '@/core/content/types';
import { fonts, layout, usePalette } from '@/ui/theme';

type ImageAsset = Extract<MediaAsset, { type: 'image' }>;
type VideoAsset = Extract<MediaAsset, { type: 'video' }>;

/** Width of the indented content column: page gutters, 52px indent, 8px card right padding. */
export function useContentWidth(): number {
  const { width } = useWindowDimensions();
  return Math.max(0, width - layout.pageGutter * 2 - layout.contentIndent - 8);
}

/** Clamp to Instagram-like bounds: no taller than 4:5, no wider than 1.91:1. */
function aspectOf(asset: { width: number | null; height: number | null }, fallback: number): number {
  if (!asset.width || !asset.height) return fallback;
  return Math.min(1.91, Math.max(0.8, asset.width / asset.height));
}

/** One image, or a natively paged carousel with position dots. Web `.mm-media`: 4px radius, no border. */
export function ImageGallery({ images }: { images: ImageAsset[] }) {
  const p = usePalette();
  const width = useContentWidth();
  const [index, setIndex] = useState(0);
  const first = images[0];
  if (!first) return null;
  const height = width / aspectOf(first, 0.8);

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  const image = (asset: ImageAsset, i: number) => (
    <Image
      key={asset.url}
      source={asset.url}
      recyclingKey={asset.url}
      placeholder={asset.blurhash ? { blurhash: asset.blurhash } : undefined}
      style={{ width, height, backgroundColor: p.surfaceRaised }}
      contentFit="cover"
      transition={imageFade}
      accessibilityLabel={asset.altText ?? `Image ${i + 1} of ${images.length}`}
    />
  );

  if (images.length === 1) {
    return <View style={[styles.frame, { width, height }]}>{image(first, 0)}</View>;
  }

  return (
    <View style={styles.galleryWrap}>
      <View style={[styles.frame, { width, height }]}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScrollEnd}
          // Let the vertical feed keep priority for diagonal drags.
          directionalLockEnabled
          nestedScrollEnabled
        >
          {images.map(image)}
        </ScrollView>
      </View>
      <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {images.map((img, i) => (
          <View
            key={img.url}
            style={[styles.dot, { backgroundColor: i === index ? p.text : p.borderStrong }]}
          />
        ))}
      </View>
    </View>
  );
}

/**
 * Inline video. Inactive cells render only the poster; the active cell mounts a
 * player (muted, looping) that is released on unmount — so recycled or
 * off-screen cells never hold decoders.
 */
export function InlineVideo({
  video,
  active,
  aspect,
}: {
  video: VideoAsset;
  active: boolean;
  /** Forced aspect (e.g. 4:5 crop for vertical moments); defaults to the asset's own. */
  aspect?: number;
}) {
  const p = usePalette();
  const width = useContentWidth();
  const height = width / (aspect ?? aspectOf(video, 16 / 9));
  return (
    <View style={[styles.frame, { width, height, backgroundColor: p.surfaceRaised }]}>
      {video.posterUrl && (
        <Image
          source={video.posterUrl}
          recyclingKey={video.posterUrl}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={imageFade}
        />
      )}
      {active ? (
        <ActivePlayer url={video.url} />
      ) : (
        // Inactive (or not yet scrolled into view): show a play badge so a poster-less clip reads as video.
        <View style={styles.playBadgeWrap} pointerEvents="none">
          <View style={styles.playBadge}>
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Path d="M8 5.5v13l10.5-6.5z" fill="#ededee" />
            </Svg>
          </View>
        </View>
      )}
      {video.durationMs != null && (
        <View style={[styles.counter, { backgroundColor: 'rgba(23,24,27,0.72)' }]}>
          <Text style={[styles.counterText, { color: '#ededee' }]}>{formatDuration(video.durationMs)}</Text>
        </View>
      )}
    </View>
  );
}

function ActivePlayer({ url }: { url: string }) {
  const player = useVideoPlayer(url, (pl) => {
    pl.muted = true;
    pl.loop = true;
    pl.audioMixingMode = 'mixWithOthers';
  });
  // Start after the view is attached (child effects run first); the web player ignores play() before that.
  useEffect(() => {
    player.play();
  }, [player]);
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      allowsPictureInPicture={false}
    />
  );
}

function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  galleryWrap: { gap: 8 },
  frame: { borderRadius: layout.mediaRadius, overflow: 'hidden' },
  counter: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  counterText: { fontFamily: fonts.uiMedium, fontSize: 11, lineHeight: 16 },
  playBadgeWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  playBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
    backgroundColor: 'rgba(23,24,27,0.72)',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
});
