import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { ArticleNode } from '@/core/content/types';
import { appKeys, forgetNode, useViewer } from '@/core/query/app-queries';
import { appJson } from '@/core/storage/kv';
import { Icon, type IconName } from '@/ui/icons';
import { ErrorNote, ListRow, Page, Section, Tabs } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { FeedLoading } from '../feed/components/feed-states';
import { formatAgo, formatCount } from '../feed/format';
import { to } from '../navigation/links';

const CREATE: { icon: IconName; label: string; path: string }[] = [
  { icon: 'feather', label: 'Article', path: '/write' },
  { icon: 'edit', label: 'Post', path: '/compose' },
  { icon: 'image', label: 'Moment', path: '/new-moment' },
  { icon: 'hash', label: 'Question', path: '/ask' },
  { icon: 'message-square', label: 'Discussion', path: '/new-discussion' },
  { icon: 'globe', label: 'World', path: '/new-world' },
];

type Shelf = 'draft' | 'published';

/** Web `/studio`: start anything, continue drafts, manage what you've published. */
export function StudioScreen() {
  const p = usePalette();
  const repository = useRepository();
  const client = useQueryClient();
  const viewer = useViewer().data;
  const [shelf, setShelf] = useState<Shelf>('draft');
  const mine = useQuery({ queryKey: appKeys.studio, queryFn: () => repository.listMyArticles() });
  const remove = useMutation({
    mutationFn: (a: ArticleNode) => repository.deleteNode(a),
    onSuccess: (_r, a) => {
      forgetNode(client, a);
      void client.invalidateQueries({ queryKey: appKeys.studio });
    },
  });
  const unsaved = appJson.get<{ title: string; body: string }>('studio.draft.new');

  const articles = mine.data ?? [];
  const drafts = articles.filter((a) => a.article.status !== 'published');
  const published = articles.filter((a) => a.article.status === 'published');
  const shown = shelf === 'draft' ? drafts : published;

  const confirmDelete = (a: ArticleNode) =>
    Alert.alert('Delete this article?', `"${a.title}" will be removed for everyone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(a) },
    ]);

  return (
    <Page refreshControl={<RefreshControl refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()} tintColor={p.textTertiary} />}>
      <Stack.Screen options={{ title: 'Studio' }} />
      <View style={[styles.stats, { borderColor: p.border, backgroundColor: p.surface }]}>
        {[
          { n: published.length, label: 'Published' },
          { n: drafts.length, label: 'Drafts' },
          { n: viewer?.followerCount ?? 0, label: 'Followers' },
        ].map((s) => (
          <View key={s.label} style={styles.stat}>
            <Text style={[styles.statN, { color: p.text }]}>{formatCount(s.n)}</Text>
            <Text style={[styles.statLabel, { color: p.textTertiary }]}>{s.label}</Text>
          </View>
        ))}
      </View>
      <Section title="Create">
        <View style={styles.grid}>
          {CREATE.map((c) => (
            <Pressable
              key={c.label}
              onPress={() => router.push(to(c.path))}
              accessibilityRole="button"
              accessibilityLabel={`New ${c.label}`}
              style={({ pressed }) => [styles.tile, { borderColor: p.border, backgroundColor: pressed ? p.surfaceSoft : p.surface }]}
            >
              <Icon name={c.icon} size={22} color={p.textSecondary} />
              <Text style={[styles.tileLabel, { color: p.text }]}>{c.label}</Text>
            </Pressable>
          ))}
        </View>
      </Section>
      {unsaved && (unsaved.title || unsaved.body) ? (
        <Section title="Unsaved">
          <ListRow title={unsaved.title || 'Untitled article'} subtitle="Saved on this device · tap to continue" onPress={() => router.push(to('/write'))} last />
        </Section>
      ) : null}
      <Section title="Your writing">
        <Tabs options={[{ value: 'draft', label: `Drafts ${drafts.length}` }, { value: 'published', label: `Published ${published.length}` }] as const} value={shelf} onChange={setShelf} />
        {mine.isPending ? <FeedLoading label="Loading your articles…" /> : null}
        <ErrorNote error={mine.error ?? remove.error} />
        {!mine.isPending && shown.length === 0 ? (
          <Text style={[styles.empty, { color: p.textTertiary }]}>{shelf === 'draft' ? 'No drafts. Start an article above.' : 'Nothing published yet.'}</Text>
        ) : null}
        {shown.map((a, i) => (
          <Pressable key={a.id} onLongPress={() => confirmDelete(a)} delayLongPress={400}>
            <ListRow
              title={a.title ?? 'Untitled'}
              subtitle={`${a.article.status === 'published' ? 'Published' : a.article.status === 'scheduled' ? 'Scheduled' : 'Draft'} · edited ${formatAgo(a.updatedAt ?? a.createdAt)} · ${a.article.readingTimeMinutes} min read`}
              onPress={() =>
                router.push(to(a.article.status === 'published' ? `/article/${encodeURIComponent(a.article.slug)}` : `/write?slug=${encodeURIComponent(a.article.slug)}`))
              }
              last={i === shown.length - 1}
            />
          </Pressable>
        ))}
        {shown.length > 0 ? <Text style={[styles.hint, { color: p.textTertiary }]}>Long-press an article to delete it.</Text> : null}
      </Section>
    </Page>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', borderWidth: 1, borderRadius: 10, paddingVertical: 14, marginTop: 12 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statN: { fontFamily: fonts.brand, fontSize: 22 },
  statLabel: { fontFamily: fonts.ui, fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  tile: { width: '31%', flexGrow: 1, aspectRatio: 1.25, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 8 },
  tileLabel: { fontFamily: fonts.uiSemiBold, fontSize: 13 },
  empty: { fontFamily: fonts.ui, fontSize: 14, paddingVertical: 16 },
  hint: { fontFamily: fonts.ui, fontSize: 12, paddingTop: 6 },
});
