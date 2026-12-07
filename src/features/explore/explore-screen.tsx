import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import type { ContentNode } from '@/core/content/types';
import { appKeys } from '@/core/query/app-queries';
import { Avatar } from '@/ui/avatar';
import { Icon, type IconName } from '@/ui/icons';
import { ErrorNote, ListRow, Page, PageTitle, SearchField, Section, useTabTopInset } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { FeedItem } from '../feed/components/cards';
import { openNode, profileHref, to } from '../navigation/links';
import { WorldRow } from '../worlds/world-row';

const PLACES: { icon: IconName; label: string; note: string; path: string }[] = [
  { icon: 'feather', label: 'Blogs', note: 'Long reads', path: '/blogs' },
  { icon: 'layers', label: 'Studio', note: 'Your work', path: '/studio' },
  { icon: 'hash', label: 'Answers', note: 'Ask a question', path: '/ask' },
  { icon: 'globe', label: 'Worlds', note: 'Communities', path: '/communities' },
];

function Places() {
  const p = usePalette();
  return (
    <View style={styles.places}>
      {PLACES.map((pl) => (
        <Pressable
          key={pl.label}
          onPress={() => (pl.path === '/communities' ? router.navigate(to('/communities')) : router.push(to(pl.path)))}
          accessibilityRole="button"
          style={({ pressed }) => [styles.place, { borderColor: p.border, backgroundColor: pressed ? p.surfaceSoft : p.surface }]}
        >
          <Icon name={pl.icon} size={20} color={p.textSecondary} />
          <View>
            <Text style={[styles.placeLabel, { color: p.text }]}>{pl.label}</Text>
            <Text style={[styles.placeNote, { color: p.textTertiary }]}>{pl.note}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

function CompactNode({ node }: { node: ContentNode }) {
  return (
    <ListRow
      title={node.title ?? node.bodyText?.slice(0, 80) ?? ''}
      subtitle={`${node.author.displayName}${node.kind === 'article' ? ` · ${node.article.readingTimeMinutes} min read` : ''}`}
      onPress={() => openNode(node)}
    />
  );
}

/** Web `/explore`: search people, Worlds and writing; browse what's public when not searching. */
export function ExploreScreen() {
  const p = usePalette();
  const top = useTabTopInset();
  const repository = useRepository();
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim());
  const results = useQuery({ queryKey: appKeys.search(q), queryFn: () => repository.search(q), enabled: q.length > 1 });
  const people = useQuery({ queryKey: appKeys.people(''), queryFn: () => repository.searchPeople(''), enabled: q.length <= 1 });
  const worlds = useQuery({ queryKey: appKeys.worlds('top'), queryFn: () => repository.listWorlds({ cursor: null }), enabled: q.length <= 1 });
  const articles = useQuery({ queryKey: ['content', 'explore', 'articles'], queryFn: () => repository.listArticles({ cursor: null }), enabled: q.length <= 1 });

  const r = results.data;
  const nothing = r && !r.people.length && !r.worlds.length && !r.articles.length && !r.questions.length && !r.posts.length;

  return (
    <Page style={{ paddingTop: top }}>
      <PageTitle title="Explore" />
      <SearchField value={query} onChangeText={setQuery} placeholder="Search people, Worlds, and articles…" />
      {q.length > 1 ? (
        <>
          {results.isPending ? <ActivityIndicator color={p.textTertiary} style={{ marginTop: 20 }} /> : null}
          <ErrorNote error={results.error} />
          {nothing ? <Text style={[styles.none, { color: p.textTertiary }]}>Nothing matches “{q}”.</Text> : null}
          {r?.people.length ? (
            <Section title="People">
              {r.people.map((u) => (
                <ListRow key={u.id} title={u.displayName} subtitle={`@${u.handle}`} left={<Avatar author={u} size={36} />} onPress={() => router.push(profileHref(u.handle))} />
              ))}
            </Section>
          ) : null}
          {r?.worlds.length ? <Section title="Worlds">{r.worlds.map((w) => <WorldRow key={w.id} world={w} />)}</Section> : null}
          {r?.articles.length ? <Section title="Articles">{r.articles.map((n) => <CompactNode key={n.id} node={n} />)}</Section> : null}
          {r?.questions.length ? <Section title="Questions">{r.questions.map((n) => <CompactNode key={n.id} node={n} />)}</Section> : null}
          {r?.posts.length ? <Section title="Posts">{r.posts.slice(0, 10).map((n) => <FeedItem key={n.id} node={n} />)}</Section> : null}
        </>
      ) : (
        <>
          <Places />
          <Section title="People to follow">
            {(people.data ?? []).slice(0, 5).map((u) => (
              <ListRow key={u.id} title={u.displayName} subtitle={u.bio || `@${u.handle}`} left={<Avatar author={u} size={36} />} onPress={() => router.push(profileHref(u.handle))} />
            ))}
          </Section>
          <Section title="Worlds">{(worlds.data?.items ?? []).slice(0, 4).map((w) => <WorldRow key={w.id} world={w} />)}</Section>
          <Section title="Latest articles">{(articles.data?.nodes ?? []).slice(0, 5).map((n) => <CompactNode key={n.id} node={n} />)}</Section>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  places: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  place: { width: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 1, borderRadius: 10 },
  placeLabel: { fontFamily: fonts.uiBold, fontSize: 14.5 },
  placeNote: { fontFamily: fonts.ui, fontSize: 12 },
  none: { fontFamily: fonts.ui, fontSize: 14, paddingTop: 16 },
});
