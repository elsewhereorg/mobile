import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Author } from '@/core/content/types';
import { Avatar } from '@/ui/avatar';
import { fonts, usePalette } from '@/ui/theme';
import { formatAgo } from '../feed/format';
import { profileHref } from '../navigation/links';

export function AuthorLine({ author, createdAt, extra, size = 28 }: { author: Author; createdAt: string; extra?: string; size?: number }) {
  const p = usePalette();
  return (
    <Pressable style={styles.row} onPress={() => router.push(profileHref(author.handle))} accessibilityRole="link">
      <Avatar author={author} size={size} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.meta, { color: p.textTertiary }]} numberOfLines={1}>
          <Text style={{ color: p.text, fontFamily: fonts.uiBold }}>{author.displayName}</Text> · @{author.handle} · {formatAgo(createdAt)}
          {extra ? ` · ${extra}` : ''}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  meta: { fontFamily: fonts.ui, fontSize: 13 },
});
