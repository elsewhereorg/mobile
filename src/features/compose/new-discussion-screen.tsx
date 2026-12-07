import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import { appKeys } from '@/core/query/app-queries';
import { Button, Chip, ErrorNote, Field, Page, SheetAction } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { KindSwitch } from './kind-switch';
import { usePublish } from './use-publish';

/** Start a discussion in a World (web World page → "New discussion"). */
export function NewDiscussionScreen() {
  const p = usePalette();
  const params = useLocalSearchParams<{ worldId?: string }>();
  const repository = useRepository();
  const worlds = useQuery({ queryKey: appKeys.worlds(''), queryFn: () => repository.listWorlds({ cursor: null }) });
  const [worldId, setWorldId] = useState<string | null>(params.worldId ?? null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const publish = usePublish(() => repository.createDiscussion({ worldId: worldId ?? '', title: title.trim(), body: body.trim() }));
  const ready = Boolean(worldId) && title.trim().length > 0 && body.trim().length > 0;
  const joined = (worlds.data?.items ?? []).filter((w) => w.isMember || w.id === worldId);

  return (
    <Page>
      <Stack.Screen
        options={{
          headerRight: () => <Button small variant="primary" label="Post" disabled={!ready} loading={publish.isPending} onPress={() => publish.mutate(undefined)} />,
        }}
      />
      {params.worldId ? null : <KindSwitch current="discussion" />}
      <View style={{ gap: 6 }}>
        <Text style={[styles.label, { color: p.textSecondary }]}>World</Text>
        {joined.length === 0 && !worlds.isPending ? (
          <Text style={[styles.note, { color: p.textTertiary }]}>Join a World first to start a discussion in it.</Text>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {joined.map((w) => (
            <Chip key={w.id} label={w.name} selected={w.id === worldId} onPress={() => setWorldId(w.id)} />
          ))}
        </ScrollView>
      </View>
      <Field label="Title" value={title} onChangeText={setTitle} placeholder="What do you want to discuss?" maxLength={180} autoFocus />
      <Field label="Body" value={body} onChangeText={setBody} placeholder="Share the details." multiline />
      <SheetAction variant="primary" label="Post" disabled={!ready} loading={publish.isPending} onPress={() => publish.mutate(undefined)} />
      <ErrorNote error={publish.error ?? worlds.error} />
    </Page>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.uiSemiBold, fontSize: 13 },
  note: { fontFamily: fonts.ui, fontSize: 13 },
});
