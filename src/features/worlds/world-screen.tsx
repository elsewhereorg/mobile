import { Image } from 'expo-image';
import { imageFade } from '@/ui/motion';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useNodeList } from '@/core/query/app-queries';
import { Button, Page, Tabs } from '@/ui/kit';
import { fonts, layout, usePalette } from '@/ui/theme';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { NodeList } from '../feed/components/node-list';
import { formatCount } from '../feed/format';
import { to } from '../navigation/links';
import { useMembership, useWorld } from './use-worlds';
import { AnnouncementsPanel, EventsPanel, MembersPanel } from './world-panels';

type Tab = 'discussions' | 'announcements' | 'events' | 'members';
const TABS: readonly { value: Tab; label: string }[] = [
  { value: 'discussions', label: 'Discussions' },
  { value: 'announcements', label: 'News' },
  { value: 'events', label: 'Events' },
  { value: 'members', label: 'Members' },
];

/** A World: cover, about, rules, membership and its discussions (web `/worlds/:slug`). */
export function WorldScreen({ slug, initialTab = 'discussions' }: { slug: string; initialTab?: Tab }) {
  const p = usePalette();
  const [tab, setTab] = useState<Tab>(initialTab);
  const world = useWorld(slug);
  const membership = useMembership();
  const w = world.data;
  const list = useNodeList('discussions', { world: w?.id ?? '' }, (repo, cursor) => repo.listDiscussions({ cursor, worldId: w?.id }), { enabled: Boolean(w) });

  if (world.isPending) return <FeedLoading label="Loading World…" />;
  if (!w) return <View style={{ padding: layout.pageGutter }}><FeedMessage title="This World didn't load" body={world.error?.message} onRetry={() => void world.refetch()} /></View>;

  const header = (
    <View style={{ gap: 12, paddingBottom: 8 }}>
      <View style={[styles.cover, { backgroundColor: w.accent || p.surfaceRaised }]}>
        {w.coverUrl ? <Image transition={imageFade} source={{ uri: w.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </View>
      <Text style={[styles.name, { color: p.text }]}>{w.name}</Text>
      <Text style={[styles.meta, { color: p.textTertiary }]}>
        {w.category} · {formatCount(w.memberCount)} members · {w.visibility === 'private' ? 'Private' : 'Public'} · by @{w.owner.handle}
      </Text>
      <Text style={[styles.about, { color: p.textSecondary }]}>{w.description}</Text>
      {w.rules ? (
        <View style={[styles.rules, { borderColor: p.border, backgroundColor: p.surface }]}>
          <Text style={[styles.rulesTitle, { color: p.text }]}>Rules</Text>
          <Text style={[styles.rulesText, { color: p.textSecondary }]}>{w.rules}</Text>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button
          label={w.isMember ? 'Joined' : 'Join'}
          icon={w.isMember ? 'check' : 'plus'}
          variant={w.isMember ? 'secondary' : 'primary'}
          loading={membership.isPending}
          onPress={() => membership.mutate({ world: w, join: !w.isMember })}
        />
        {w.isMember ? (
          <Button label="New discussion" icon="edit" onPress={() => router.push(to(`/new-discussion?worldId=${encodeURIComponent(w.id)}`))} />
        ) : null}
      </View>
      <Tabs options={TABS} value={tab} onChange={setTab} />
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: w.name }} />
      {tab === 'discussions' ? (
        <NodeList list={list} header={header} emptyTitle="No discussions yet" emptyBody={w.isMember ? 'Start the first one.' : 'Join to start one.'} />
      ) : (
        <Page>
          {header}
          {tab === 'announcements' ? <AnnouncementsPanel world={w} /> : tab === 'events' ? <EventsPanel world={w} /> : <MembersPanel world={w} />}
        </Page>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  cover: { height: 130, borderRadius: 8, overflow: 'hidden', marginTop: 8 },
  name: { fontFamily: fonts.brand, fontSize: 28, letterSpacing: -1 },
  meta: { fontFamily: fonts.ui, fontSize: 12.5 },
  about: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24 },
  rules: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 4 },
  rulesTitle: { fontFamily: fonts.uiBold, fontSize: 13 },
  rulesText: { fontFamily: fonts.ui, fontSize: 13.5, lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 10 },
});
