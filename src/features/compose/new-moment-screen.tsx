import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { PickedMedia } from '@/core/content/social';
import { Icon } from '@/ui/icons';
import { Button, Chip, ErrorNote, Field, Page } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { to } from '../navigation/links';
import { KindSwitch } from './kind-switch';
import { captureWithCamera, pickFromLibrary } from './pick-media';
import { usePublish } from './use-publish';

function VideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (pl) => {
    pl.loop = true;
    pl.muted = true;
    pl.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />;
}

/** Web Moments → "New moment": pick or shoot a photo/video, caption, alt text, post or story. */
export function NewMomentScreen() {
  const p = usePalette();
  const { width } = useWindowDimensions();
  const repository = useRepository();
  const [media, setMedia] = useState<PickedMedia | null>(null);
  const [caption, setCaption] = useState('');
  const [altText, setAltText] = useState('');
  const [kind, setKind] = useState<'post' | 'story'>('post');
  const [pickError, setPickError] = useState<unknown>(null);
  const publish = usePublish(
    () => {
      if (!media) throw new Error('Choose a photo or video first.');
      return repository.createMoment({ media, caption: caption.trim(), altText: altText.trim(), kind });
    },
    { close: false, onCreated: () => router.dismissTo(to('/reels')) },
  );

  const choose = async (source: 'library' | 'camera') => {
    setPickError(null);
    try {
      const picked = source === 'library' ? await pickFromLibrary() : await captureWithCamera();
      if (picked) setMedia(picked);
    } catch (err) {
      setPickError(err);
    }
  };

  const previewWidth = width - 34;
  const aspect = media?.width && media.height ? Math.min(Math.max(media.width / media.height, 0.6), 1.6) : 0.8;

  return (
    <Page>
      <Stack.Screen
        options={{
          headerLeft: () => <Button small variant="ghost" label="Cancel" onPress={() => router.back()} />,
          headerRight: () => <Button small variant="primary" label="Share" disabled={!media} loading={publish.isPending} onPress={() => publish.mutate(undefined)} />,
        }}
      />
      <KindSwitch current="moment" />
      {media ? (
        <Pressable onPress={() => void choose('library')} accessibilityLabel="Change photo or video">
          <View style={[styles.preview, { width: previewWidth, height: previewWidth / aspect, backgroundColor: p.surfaceRaised }]}>
            {media.type === 'video' ? <VideoPreview uri={media.uri} /> : <Image source={{ uri: media.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />}
            <View style={[styles.badge, { backgroundColor: 'rgba(23,24,27,0.72)' }]}>
              <Text style={styles.badgeText}>Change</Text>
            </View>
          </View>
        </Pressable>
      ) : (
        <View style={styles.pickers}>
          <Pressable
            onPress={() => void choose('library')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.pick, { borderColor: p.border, backgroundColor: pressed ? p.surfaceSoft : p.surface }]}
          >
            <Icon name="image" size={28} color={p.textSecondary} />
            <Text style={[styles.pickLabel, { color: p.text }]}>Choose from library</Text>
          </Pressable>
          <Pressable
            onPress={() => void choose('camera')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.pick, { borderColor: p.border, backgroundColor: pressed ? p.surfaceSoft : p.surface }]}
          >
            <Icon name="camera" size={28} color={p.textSecondary} />
            <Text style={[styles.pickLabel, { color: p.text }]}>Use camera</Text>
          </Pressable>
        </View>
      )}
      <ErrorNote error={pickError} />
      <Field label="Caption" value={caption} onChangeText={setCaption} placeholder="Add a caption" maxLength={500} multiline style={{ minHeight: 72 }} />
      <Field
        label="Alt text"
        value={altText}
        onChangeText={setAltText}
        placeholder="Describe the photo for people who can't see it"
        hint="Read aloud by screen readers."
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Moment" selected={kind === 'post'} onPress={() => setKind('post')} />
        <Chip label="Story · 24h" selected={kind === 'story'} onPress={() => setKind('story')} />
      </View>
      <ErrorNote error={publish.error} />
    </Page>
  );
}

const styles = StyleSheet.create({
  preview: { borderRadius: 6, overflow: 'hidden', alignSelf: 'center' },
  badge: { position: 'absolute', right: 10, bottom: 10, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  badgeText: { color: '#fff', fontFamily: fonts.uiSemiBold, fontSize: 12 },
  pickers: { flexDirection: 'row', gap: 12 },
  pick: { flex: 1, aspectRatio: 0.85, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  pickLabel: { fontFamily: fonts.uiSemiBold, fontSize: 13, textAlign: 'center' },
});
