import { Image } from 'expo-image';
import { imageFade } from '@/ui/motion';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ArticleNode, ContentNode, DiscussionNode, MediaAsset, PostNode, QuestionNode, ReelNode } from '@/core/content/types';
import { Icon } from '@/ui/icons';
import { fonts, layout, usePalette } from '@/ui/theme';
import { useIsActiveMedia } from '../active-media';
import { openNode } from '../../navigation/links';
import { formatTimestamp } from '../format';
import { BodyText, FeedCard, MentionText } from './feed-card';
import { ImageGallery, InlineVideo, useContentWidth } from './media';

const images = (media: MediaAsset[]) =>
  media.filter((m): m is Extract<MediaAsset, { type: 'image' }> => m.type === 'image');
const firstVideo = (media: MediaAsset[]) =>
  media.find((m): m is Extract<MediaAsset, { type: 'video' }> => m.type === 'video');

/** Microblog post: text, optional image gallery or inline video. */
export const PostCard = memo(function PostCard({ node }: { node: PostNode }) {
  const active = useIsActiveMedia(node.id);
  const video = firstVideo(node.media);
  const gallery = images(node.media);
  return (
    <FeedCard node={node}>
      {node.bodyText ? <BodyText>{node.bodyText}</BodyText> : null}
      {video ? (
        <InlineVideo video={video} active={active} />
      ) : gallery.length > 0 ? (
        // Keyed so a recycled cell starts its carousel at the first image.
        <ImageGallery key={node.id} images={gallery} />
      ) : null}
      {node.quoted ? <QuotedPost quoted={node.quoted} /> : null}
    </FeedCard>
  );
});

/** The post a quote embeds (web `.quoted-post`), one level deep. */
export function QuotedPost({ quoted }: { quoted: PostNode | 'unavailable' }) {
  const p = usePalette();
  if (quoted === 'unavailable') {
    return (
      <View style={[styles.quote, { borderColor: p.border }]}>
        <Text style={[styles.quoteGone, { color: p.textTertiary }]}>This post is no longer available.</Text>
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => openNode(quoted)}
      accessibilityRole="link"
      accessibilityLabel={`Quoted post by ${quoted.author.displayName}`}
      style={({ pressed }) => [styles.quote, { borderColor: p.border }, pressed && { backgroundColor: p.surfaceSoft }]}
    >
      <Text style={[styles.quoteMeta, { color: p.textTertiary }]} numberOfLines={1}>
        <Text style={{ color: p.text, fontFamily: fonts.uiBold }}>{quoted.author.displayName}</Text> @{quoted.author.handle} · {formatTimestamp(quoted.createdAt)}
      </Text>
      {quoted.bodyText ? (
        <Text style={[styles.quoteBody, { color: p.text }]} numberOfLines={5}>
          <MentionText text={quoted.bodyText} linked={false} />
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Moment (reel) preview: caption + vertical media cropped to 4:5. */
export const ReelCard = memo(function ReelCard({ node }: { node: ReelNode }) {
  const active = useIsActiveMedia(node.id);
  const video = firstVideo(node.media);
  const gallery = images(node.media);
  return (
    <FeedCard node={node}>
      {node.bodyText ? <BodyText>{node.bodyText}</BodyText> : null}
      {video ? (
        <InlineVideo video={video} active={active} aspect={4 / 5} />
      ) : gallery.length > 0 ? (
        <ImageGallery key={node.id} images={gallery} />
      ) : null}
    </FeedCard>
  );
});

/** Article preview in the web `.blog-card` style: cover, title, excerpt, byline. */
export const ArticleCard = memo(function ArticleCard({ node }: { node: ArticleNode }) {
  const p = usePalette();
  const width = useContentWidth();
  const coverHeight = Math.round(width * (9 / 16));
  const { article } = node;
  return (
    <FeedCard node={node}>
      <View style={[styles.cover, { height: coverHeight, backgroundColor: p.surfaceRaised }]}>
        {article.coverUrl ? (
          <Image
            source={article.coverUrl}
            recyclingKey={article.coverUrl}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={imageFade}
          />
        ) : (
          <Text style={[styles.coverInitial, { color: p.textTertiary }]}>
            {(node.title ?? '?').slice(0, 1).toUpperCase()}
          </Text>
        )}
      </View>
      <View style={styles.articleText}>
        <Text style={[styles.articleTitle, { color: p.text }]} numberOfLines={3}>
          {node.title}
        </Text>
        {article.excerpt ? (
          <Text style={[styles.excerpt, { color: p.textSecondary }]} numberOfLines={2}>
            {article.excerpt}
          </Text>
        ) : null}
        <Text style={[styles.byline, { color: p.textTertiary }]} numberOfLines={1}>
          {article.readingTimeMinutes} min read
          {article.tags.length > 0 ? `  ·  ${article.tags.map((t) => `#${t}`).join('  ')}` : ''}
        </Text>
      </View>
    </FeedCard>
  );
});

/** Question in the web Answers-row style: title, prompt, answer count and acceptance. */
export const QuestionCard = memo(function QuestionCard({ node }: { node: QuestionNode }) {
  const p = usePalette();
  const { question } = node;
  return (
    <FeedCard node={node}>
      <View style={styles.questionTitleRow}>
        <View style={styles.chevron}>
          <Icon name="chevron-right" size={14} color={p.textTertiary} />
        </View>
        <Text style={[styles.questionTitle, { color: p.text }]}>{node.title}</Text>
      </View>
      {node.bodyText ? <BodyText lines={3}>{node.bodyText}</BodyText> : null}
      <View style={styles.questionMeta}>
        <View style={styles.metaItem}>
          <Icon name="message-circle" size={13} color={p.textTertiary} />
          <Text style={[styles.metaText, { color: p.textTertiary }]}>
            {question.answerCount === 1 ? '1 answer' : `${question.answerCount} answers`}
          </Text>
        </View>
        {question.acceptedAnswerId ? (
          <View style={styles.metaItem}>
            <Icon name="check" size={13} color={p.leaf} strokeWidth={2.2} />
            <Text style={[styles.accepted, { color: p.leaf }]}>Answer accepted</Text>
          </View>
        ) : null}
      </View>
      {question.topics.length > 0 ? (
        <Text style={[styles.metaText, { color: p.textTertiary }]}>
          {question.topics.map((t) => `#${t}`).join('  ')}
        </Text>
      ) : null}
    </FeedCard>
  );
});

/** World discussion row: title, opening lines, score and reply count. */
export const DiscussionCard = memo(function DiscussionCard({ node }: { node: DiscussionNode }) {
  const p = usePalette();
  return (
    <FeedCard node={node}>
      <Text style={[styles.questionTitle, { color: p.text }]}>{node.title}</Text>
      {node.bodyText ? <BodyText lines={3}>{node.bodyText}</BodyText> : null}
      <View style={styles.questionMeta}>
        <View style={styles.metaItem}>
          <Icon name="chevron-up" size={13} color={p.textTertiary} strokeWidth={2.2} />
          <Text style={[styles.metaText, { color: p.textTertiary }]}>{node.metrics.score} points</Text>
        </View>
        {node.discussion.isPinned ? <Text style={[styles.metaText, { color: p.lavender }]}>Pinned</Text> : null}
      </View>
    </FeedCard>
  );
});

/** Renders any feed node with the card for its kind. */
export function FeedItem({ node }: { node: ContentNode }) {
  switch (node.kind) {
    case 'post':
      return <PostCard node={node} />;
    case 'reel':
      return <ReelCard node={node} />;
    case 'article':
      return <ArticleCard node={node} />;
    case 'question':
      return <QuestionCard node={node} />;
    case 'discussion':
      return <DiscussionCard node={node} />;
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  quote: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11, gap: 5 },
  quoteMeta: { fontFamily: fonts.ui, fontSize: 12.5, lineHeight: 17 },
  quoteBody: { fontFamily: fonts.text, fontSize: 15, lineHeight: 22 },
  quoteGone: { fontFamily: fonts.ui, fontSize: 13.5, fontStyle: 'italic' },
  cover: {
    borderRadius: layout.mediaRadius,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverInitial: { fontFamily: fonts.text, fontSize: 40 },
  articleText: { gap: 6 },
  articleTitle: { fontFamily: fonts.uiMedium, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  excerpt: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21 },
  byline: { fontFamily: fonts.ui, fontSize: 11, lineHeight: 16, marginTop: 2 },
  questionTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  chevron: { paddingTop: 3 },
  questionTitle: { flex: 1, fontFamily: fonts.uiBold, fontSize: 15, lineHeight: 21, letterSpacing: -0.15 },
  questionMeta: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontFamily: fonts.ui, fontSize: 11, lineHeight: 16 },
  accepted: { fontFamily: fonts.uiSemiBold, fontSize: 13, lineHeight: 18 },
});
