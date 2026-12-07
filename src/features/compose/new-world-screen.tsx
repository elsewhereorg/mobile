import { useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import { appKeys } from '@/core/query/app-queries';
import { Button, Chip, ErrorNote, Field, Page } from '@/ui/kit';
import { worldHref } from '../navigation/links';
import { usePublish } from './use-publish';

/** Web "Start a World": name, purpose, category, house rules, visibility. */
export function NewWorldScreen() {
  const repository = useRepository();
  const client = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [rules, setRules] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const publish = usePublish(
    () => repository.createWorld({ name: name.trim(), description: description.trim(), category: category.trim() || 'Community', rules: rules.trim(), visibility }),
    {
      onCreated: (world) => {
        void client.invalidateQueries({ queryKey: appKeys.worldsAll });
        router.push(worldHref(world.slug));
      },
    },
  );
  const ready = name.trim().length > 1 && description.trim().length > 0;

  return (
    <Page>
      <Stack.Screen
        options={{
          headerRight: () => <Button small variant="primary" label="Create" disabled={!ready} loading={publish.isPending} onPress={() => publish.mutate(undefined)} />,
        }}
      />
      <Field label="Name" value={name} onChangeText={setName} placeholder="Name your World" maxLength={100} autoFocus />
      <Field label="About" value={description} onChangeText={setDescription} placeholder="What is this community about?" maxLength={500} multiline />
      <Field label="Category" value={category} onChangeText={setCategory} placeholder="Community" />
      <Field label="Rules" value={rules} onChangeText={setRules} placeholder="House rules members agree to" multiline />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Public" selected={visibility === 'public'} onPress={() => setVisibility('public')} />
        <Chip label="Private" selected={visibility === 'private'} onPress={() => setVisibility('private')} />
      </View>
      <ErrorNote error={publish.error} />
      <Button label="Create World" variant="primary" disabled={!ready} loading={publish.isPending} onPress={() => publish.mutate(undefined)} />
    </Page>
  );
}
