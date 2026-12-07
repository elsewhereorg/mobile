import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { imageFade } from '@/ui/motion';
import { router, Stack } from 'expo-router';
import { Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import { appKeys, useViewerId } from '@/core/query/app-queries';
import { IconButton, Page } from '@/ui/kit';
import { fonts, layout, usePalette } from '@/ui/theme';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { formatTimestamp } from '../feed/format';
import { AuthorLine } from '../threads/node-header';
import { to } from '../navigation/links';
import { ArticleBody } from './article-body';
import { ArticleComments } from './article-comments';

/** The long-form reader: serif body, generous measure, author and reading time. */
export function ArticleScreen({ slug, authorId = null }: { slug: string; authorId?: string | null }) {
  const p = usePalette();
  const { width } = useWindowDimensions();
  const repository = useRepository();
  const viewerId = useViewerId();
  const article = useQuery({ queryKey: appKeys.article(slug, authorId), queryFn: () => repository.getArticle(slug, authorId) });

  if (article.isPending) return <FeedLoading label="Loading article…" />;
  const a = article.data;
  if (!a) return <Page><FeedMessage title="This article didn't load" body={article.error?.message} onRetry={() => void article.refetch()} /></Page>;
  const mine = a.author.id === viewerId;

  return (
    <Page style={{ gap: 18 }}>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => (
            <View style={{ flexDirection: 'row' }}>
              {mine ? <IconButton icon="edit" label="Edit" onPress={() => router.push(to(`/write?slug=${encodeURIComponent(a.article.slug)}`))} /> : null}
              <IconButton icon="send" label="Share" onPress={() => void Share.share({ message: `${a.title} by ${a.author.displayName}` })} />
            </View>
          ),
        }}
      />
      {a.article.status !== 'published' ? (
        <Text style={[styles.status, { color: p.coral, borderColor: p.coral }]}>{a.article.status === 'draft' ? 'Draft' : 'Scheduled'} · only you can see this</Text>
      ) : null}
      <Text style={[styles.title, { color: p.text }]}>{a.title}</Text>
      {a.article.excerpt ? <Text style={[styles.excerpt, { color: p.textSecondary }]}>{a.article.excerpt}</Text> : null}
      <AuthorLine author={a.author} createdAt={a.createdAt} extra={`${a.article.readingTimeMinutes} min read`} size={32} />
      {a.article.coverUrl ? (
        <Image transition={imageFade} source={{ uri: a.article.coverUrl }} style={{ width: width - layout.pageGutter * 2, aspectRatio: 16 / 9, borderRadius: layout.mediaRadius }} contentFit="cover" />
      ) : null}
      {a.bodyAst ? <ArticleBody ast={a.bodyAst} /> : <Text style={[styles.excerpt, { color: p.text }]}>{a.bodyText}</Text>}
      <Text style={[styles.foot, { color: p.textTertiary, borderTopColor: p.border }]}>
        {a.article.tags.map((t) => `#${t}`).join('  ')}
        {a.article.tags.length ? '\n' : ''}Published {formatTimestamp(a.createdAt)}
      </Text>
      {a.article.status === 'published' ? <ArticleComments article={a} /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.brand, fontSize: 34, lineHeight: 40, letterSpacing: -1.2, marginTop: 8 },
  excerpt: { fontFamily: fonts.textItalic, fontSize: 19, lineHeight: 28 },
  status: { alignSelf: 'flex-start', fontFamily: fonts.uiSemiBold, fontSize: 12, borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3, marginTop: 8 },
  foot: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 20, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
});
