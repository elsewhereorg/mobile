import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

import type { ContentNode } from '@/core/content/types';
import { Avatar } from '@/ui/avatar';
import { fonts, layout, usePalette } from '@/ui/theme';
import { formatTimestamp } from '../format';
import { openNode, profileHref } from '../../navigation/links';
import { ActionBar } from './action-bar';

const KIND_LABEL: Partial<Record<ContentNode['kind'], string>> = {
  reel: 'Moment',
  article: 'Article',
  question: 'Question',
  discussion: 'Discussion',
};

function shareMessage(node: ContentNode): string {
  const text = node.title ?? node.bodyText ?? '';
  return `${node.author.displayName} (@${node.author.handle}) on Elsewhere:\n\n${text}`.trim();
}

/**
 * Web `.post-card` on the home route at phone width: avatar + name/meta header,
 * content and actions indented 52px to align under the name. Long-press opens
 * the native share sheet.
 */
export function FeedCard({ node, children }: { node: ContentNode; children: ReactNode }) {
  const p = usePalette();
  const kind = KIND_LABEL[node.kind];
  return (
    <Pressable
      onPress={() => openNode(node)}
      onLongPress={() => void Share.share({ message: shareMessage(node) })}
      delayLongPress={350}
      accessibilityHint="Long press to share"
      style={styles.card}
    >
      <Pressable
        style={styles.header}
        onPress={() => router.push(profileHref(node.author.handle))}
        accessibilityRole="link"
        accessibilityLabel={`${node.author.displayName}'s profile`}
      >
        <Avatar author={node.author} />
        <View style={styles.author}>
          <Text style={[styles.name, { color: p.text }]} numberOfLines={1}>
            {node.author.displayName}
          </Text>
          <Text style={[styles.meta, { color: p.textTertiary }]} numberOfLines={2}>
            @{node.author.handle} · {formatTimestamp(node.createdAt)}
            {kind ? ` · ${kind}` : ''}
          </Text>
        </View>
      </Pressable>
      <View style={styles.content}>{children}</View>
      <ActionBar node={node} />
    </Pressable>
  );
}

/** Web `.post-body` at phone width: Newsreader 16 / 1.55. */
export function BodyText({ children, lines }: { children: string; lines?: number }) {
  const p = usePalette();
  return (
    <Text style={[styles.body, { color: p.text }]} numberOfLines={lines}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: { paddingTop: 18, paddingRight: 8, paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: layout.headerGap },
  author: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontFamily: fonts.uiBold, fontSize: 14, lineHeight: 18, letterSpacing: -0.14 },
  meta: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 18 },
  content: { marginTop: 6, marginBottom: 10, marginLeft: layout.contentIndent, gap: 10 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24.8, letterSpacing: -0.05 },
});
