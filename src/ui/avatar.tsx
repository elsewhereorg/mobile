import { Image } from 'expo-image';
import { imageFade } from './motion';
import { StyleSheet, Text, View } from 'react-native';

import type { Author } from '@/core/content/types';
import { fonts, layout, usePalette } from './theme';

/**
 * Web `.post-avatar-link .avatar`: circle on the accent colour with the
 * author's initial, wrapped in a 3px ring of the page background.
 */
export function Avatar({ author, size = layout.avatar }: { author: Author; size?: number }) {
  const p = usePalette();
  const ring = 3;
  const outer = size + ring * 2;
  return (
    <View
      style={[
        styles.ring,
        { width: outer, height: outer, borderRadius: outer / 2, margin: -ring, borderColor: p.background },
      ]}
    >
      {author.avatarUrl ? (
        <Image
          source={author.avatarUrl}
          recyclingKey={author.id}
          style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: p.accent }}
          contentFit="cover"
          transition={imageFade}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View
          style={[styles.initial, { width: size, height: size, borderRadius: size / 2, backgroundColor: p.accent }]}
        >
          <Text style={[styles.initialText, { color: p.accentForeground, fontSize: size * (14 / 36) }]}>
            {(author.displayName || author.handle).slice(0, 1).toUpperCase()}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  initial: { alignItems: 'center', justifyContent: 'center' },
  initialText: { fontFamily: fonts.uiBold },
});
