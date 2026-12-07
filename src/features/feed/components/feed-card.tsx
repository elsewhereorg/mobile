import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

import type { ReportTarget } from '@/core/content/social';
import type { ContentNode } from '@/core/content/types';
import { Avatar } from '@/ui/avatar';
import { Icon } from '@/ui/icons';
import { MenuSheet } from '@/ui/menu-sheet';
import { fonts, layout, usePalette } from '@/ui/theme';
import { useSafetyMenu } from '../../safety/use-safety';
import { mentionParts } from '../mentions';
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
const REPORT_TARGET: Partial<Record<ContentNode['kind'], ReportTarget>> = {
  post: 'post',
  reel: 'moment',
  article: 'article',
  question: 'question',
  discussion: 'discussion',
};

/** The "…" menu on someone else's card: report the item, mute or block its author. */
function CardMenu({ node }: { node: ContentNode }) {
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const type = REPORT_TARGET[node.kind];
  const items = useSafetyMenu(node.author, type ? { type, id: node.remoteId, label: `this ${KIND_LABEL[node.kind]?.toLowerCase() ?? 'post'}` } : undefined);
  if (items.length === 0) return null;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="More actions" style={({ pressed }) => [styles.more, pressed && { backgroundColor: p.surfaceSoft }]}>
        <Icon name="more" size={18} color={p.textTertiary} />
      </Pressable>
      <MenuSheet visible={open} onClose={() => setOpen(false)} title={`@${node.author.handle}`} items={items} />
    </>
  );
}

export function FeedCard({ node, children }: { node: ContentNode; children: ReactNode }) {
  const p = usePalette();
  const kind = KIND_LABEL[node.kind];
  const repostedBy = node.kind === 'post' ? node.repostedBy : null;
  return (
    <Pressable
      onPress={() => openNode(node)}
      onLongPress={() => void Share.share({ message: shareMessage(node) })}
      delayLongPress={350}
      accessibilityHint="Long press to share"
      style={styles.card}
    >
      {repostedBy ? (
        <Pressable onPress={() => router.push(profileHref(repostedBy.handle))} style={styles.reposted} accessibilityRole="link">
          <Icon name="repeat" size={13} color={p.textTertiary} />
          <Text style={[styles.repostedText, { color: p.textTertiary }]} numberOfLines={1}>
            {repostedBy.displayName || `@${repostedBy.handle}`} reposted
          </Text>
        </Pressable>
      ) : null}
      <View style={styles.headerRow}>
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
      <CardMenu node={node} />
      </View>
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
      <MentionText text={children} />
    </Text>
  );
}

/** Text with @handles as profile links. Nest inside a <Text> that carries the style. */
export function MentionText({ text, linked = true }: { text: string; linked?: boolean }) {
  const p = usePalette();
  return mentionParts(text).map((part, i) =>
    part.handle ? (
      <Text
        key={i}
        style={{ color: p.accentStrong, fontFamily: fonts.uiMedium }}
        onPress={linked ? () => router.push(profileHref(part.handle as string)) : undefined}
        accessibilityRole={linked ? 'link' : undefined}
      >
        {part.text}
      </Text>
    ) : (
      part.text
    ),
  );
}

const styles = StyleSheet.create({
  card: { paddingTop: 18, paddingRight: 8, paddingBottom: 24 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  header: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: layout.headerGap },
  more: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  reposted: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: layout.contentIndent, marginBottom: 6 },
  repostedText: { fontFamily: fonts.uiMedium, fontSize: 12.5 },
  author: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontFamily: fonts.uiBold, fontSize: 14, lineHeight: 18, letterSpacing: -0.14 },
  meta: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 18 },
  content: { marginTop: 6, marginBottom: 10, marginLeft: layout.contentIndent, gap: 10 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24.8, letterSpacing: -0.05 },
});
