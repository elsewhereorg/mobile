import { Image } from 'expo-image';
import { imageFade } from '@/ui/motion';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { World } from '@/core/content/social';
import { fonts, usePalette } from '@/ui/theme';
import { formatCount } from '../feed/format';
import { worldHref } from '../navigation/links';

/** Web World card: cover thumbnail, name, category and members, joined state. */
export function WorldRow({ world }: { world: World }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={() => router.push(worldHref(world.slug))}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, { borderBottomColor: p.border }, pressed && { backgroundColor: p.surfaceSoft }]}
    >
      <View style={[styles.thumb, { backgroundColor: world.accent || p.surfaceRaised }]}>
        {world.coverUrl ? (
          <Image transition={imageFade} source={{ uri: world.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={world.id} />
        ) : (
          <Text style={[styles.initial, { color: p.text }]}>{world.name.slice(0, 1)}</Text>
        )}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[styles.name, { color: p.text }]} numberOfLines={1}>
          {world.name}
        </Text>
        <Text style={[styles.meta, { color: p.textTertiary }]} numberOfLines={1}>
          {world.category} · {formatCount(world.memberCount)} members{world.isMember ? ' · Joined' : ''}
        </Text>
        <Text style={[styles.desc, { color: p.textSecondary }]} numberOfLines={2}>
          {world.description}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 13, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  thumb: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: fonts.brand, fontSize: 22 },
  name: { fontFamily: fonts.uiBold, fontSize: 15.5 },
  meta: { fontFamily: fonts.ui, fontSize: 12 },
  desc: { fontFamily: fonts.ui, fontSize: 13.5, lineHeight: 19 },
});
