import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { useState } from 'react';

import { useRepository } from '@/core/api/repository-context';
import { appKeys, useViewer } from '@/core/query/app-queries';
import { Button, ErrorNote, Field, Page, SheetAction } from '@/ui/kit';

export function EditProfileScreen() {
  const repository = useRepository();
  const client = useQueryClient();
  const viewer = useViewer().data;
  const [displayName, setDisplayName] = useState(viewer?.displayName ?? '');
  const [bio, setBio] = useState(viewer?.bio ?? '');
  const [website, setWebsite] = useState(viewer?.website ?? '');
  const save = useMutation({
    mutationFn: () => repository.updateProfile({ displayName: displayName.trim(), bio: bio.trim(), website: website.trim() }),
    onSuccess: (updated) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      client.setQueryData(appKeys.viewer, updated);
      client.setQueryData(appKeys.profile(updated.handle), updated);
      router.back();
    },
  });
  return (
    <Page>
      <Stack.Screen options={{ headerRight: () => <Button small variant="primary" label="Save" loading={save.isPending} disabled={!displayName.trim()} onPress={() => save.mutate()} /> }} />
      <Field label="Name" value={displayName} onChangeText={setDisplayName} maxLength={80} />
      <Field label="Bio" value={bio} onChangeText={setBio} placeholder="Say something about yourself" multiline />
      <Field label="Website" value={website} onChangeText={setWebsite} placeholder="https://" autoCapitalize="none" keyboardType="url" />
      <SheetAction variant="primary" label="Save" loading={save.isPending} disabled={!displayName.trim()} onPress={() => save.mutate()} />
      <ErrorNote error={save.error} />
    </Page>
  );
}
