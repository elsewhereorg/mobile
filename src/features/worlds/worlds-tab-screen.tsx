import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';

import { useNodeList } from '@/core/query/app-queries';
import { Button, PageTitle, SearchField, Tabs, useTabTopInset } from '@/ui/kit';
import { layout, usePalette } from '@/ui/theme';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { NodeList } from '../feed/components/node-list';
import { to } from '../navigation/links';
import { useWorlds } from './use-worlds';
import { WorldRow } from './world-row';

type Section = 'worlds' | 'discussions' | 'answers';
const SECTIONS = [
  { value: 'worlds', label: 'Worlds' },
  { value: 'discussions', label: 'Discussions' },
  { value: 'answers', label: 'Answers' },
] as const;

const ACTION: Record<Section, { label: string; path: string }> = {
  worlds: { label: 'Start a World', path: '/new-world' },
  discussions: { label: 'New discussion', path: '/new-discussion' },
  answers: { label: 'Ask', path: '/ask' },
};

function Header({ section, onSection, query, onQuery }: { section: Section; onSection: (s: Section) => void; query: string; onQuery: (q: string) => void }) {
  return (
    <View style={{ gap: 12, paddingBottom: 6 }}>
      <PageTitle
        title={SECTIONS.find((s) => s.value === section)?.label ?? 'Worlds'}
        right={<Button small icon="plus" label={ACTION[section].label} onPress={() => router.push(to(ACTION[section].path))} />}
      />
      <Tabs options={SECTIONS} value={section} onChange={onSection} />
      <SearchField value={query} onChangeText={onQuery} placeholder={`Search ${section}`} />
    </View>
  );
}

function WorldsList({ header, query }: { header: React.ReactElement; query: string }) {
  const p = usePalette();
  const top = useTabTopInset();
  const { worlds, isPending, error, refetch, isRefetching, hasNextPage, fetchNextPage, isFetchingNextPage } = useWorlds(query);
  return (
    <FlashList
      data={worlds}
      keyExtractor={(w) => w.id}
      renderItem={({ item }) => <WorldRow world={item} />}
      style={{ backgroundColor: p.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: top, paddingHorizontal: layout.pageGutter, paddingBottom: 40 }}
      ListHeaderComponent={header}
      refreshControl={<RefreshControl refreshing={isRefetching && !isFetchingNextPage} onRefresh={() => void refetch()} tintColor={p.textTertiary} />}
      onEndReached={() => hasNextPage && !isFetchingNextPage && void fetchNextPage()}
      ListFooterComponent={isFetchingNextPage ? <ActivityIndicator color={p.textTertiary} /> : null}
      ListEmptyComponent={
        isPending ? <FeedLoading label="Loading Worlds…" /> : error ? <FeedMessage title="Worlds didn't load" body={error.message} onRetry={() => void refetch()} /> : <FeedMessage title="No Worlds found" body="Start one yourself." />
      }
    />
  );
}

function DiscussionsList({ header, query }: { header: React.ReactElement; query: string }) {
  const top = useTabTopInset();
  const list = useNodeList('discussions', { query }, (repo, cursor) => repo.listDiscussions({ cursor, query }));
  return <NodeList list={list} header={header} topInset={top} emptyTitle="No discussions yet" emptyBody="Join a World and start one." />;
}

function AnswersList({ header, query }: { header: React.ReactElement; query: string }) {
  const top = useTabTopInset();
  const list = useNodeList('questions', { query }, (repo, cursor) => repo.listQuestions({ cursor, query }));
  return <NodeList list={list} header={header} topInset={top} emptyTitle="No questions yet" emptyBody="Ask the first one." />;
}

/** Communities in one tab: Worlds, their Discussions, and Answers (Q&A), as in the web nav. */
export function WorldsTabScreen() {
  const [section, setSection] = useState<Section>('worlds');
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query.trim());
  const header = <Header section={section} onSection={setSection} query={query} onQuery={setQuery} />;
  if (section === 'worlds') return <WorldsList header={header} query={deferred} />;
  if (section === 'discussions') return <DiscussionsList header={header} query={deferred} />;
  return <AnswersList header={header} query={deferred} />;
}
