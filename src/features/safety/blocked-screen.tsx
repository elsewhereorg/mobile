import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import type { Relation } from '@/core/content/social';
import { Avatar } from '@/ui/avatar';
import { Button, ListRow, Page, Section } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { FeedLoading, FeedMessage } from '../feed/components/feed-states';
import { useRelations, useSetRelation } from './use-safety';

/** Settings › Blocked and muted: undo either. */
export function BlockedScreen() {
  const p = usePalette();
  const relations = useRelations();
  const setRelation = useSetRelation();

  if (relations.isPending) return <FeedLoading label="Loading…" />;
  if (relations.error) return <Page><FeedMessage title="This list didn't load" body={relations.error.message} onRetry={() => void relations.refetch()} /></Page>;
  const list = relations.data ?? [];
  const group = (kind: Relation['kind']) => list.filter((r) => r.kind === kind);

  const rows = (items: Relation[], undo: string) =>
    items.map((r, i) => (
      <ListRow
        key={r.id}
        title={r.target.displayName || `@${r.target.handle}`}
        subtitle={`@${r.target.handle}`}
        left={<Avatar author={r.target} size={36} />}
        right={<Button small label={undo} onPress={() => setRelation.mutate({ target: r.target, kind: r.kind, on: false })} />}
        last={i === items.length - 1}
      />
    ));

  return (
    <Page style={{ gap: 22 }}>
      <Stack.Screen options={{ title: 'Blocked and muted' }} />
      {list.length === 0 ? (
        <FeedMessage title="Nobody here" body="People you block or mute from their profile or a post's … menu appear here." />
      ) : (
        <>
          {group('block').length ? <Section title="Blocked">{rows(group('block'), 'Unblock')}</Section> : null}
          {group('mute').length ? <Section title="Muted">{rows(group('mute'), 'Unmute')}</Section> : null}
          <View>
            <Text style={[styles.note, { color: p.textTertiary }]}>
              Muted people can still see and reply to you; you just stop seeing them. Blocked people cannot see your posts, follow you or message you.
            </Text>
          </View>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  note: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 19 },
});
