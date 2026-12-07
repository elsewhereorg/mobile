import { Stack } from 'expo-router';
import { useState } from 'react';

import { useRepository } from '@/core/api/repository-context';
import { Button, ErrorNote, Field, Page, SheetAction } from '@/ui/kit';
import { KindSwitch } from './kind-switch';
import { usePublish } from './use-publish';

const parseTopics = (text: string) =>
  [...new Set(text.split(',').map((t) => t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 5);

/** Web Answers → "Ask": a title, optional context, and up to five topics. */
export function AskScreen() {
  const repository = useRepository();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [topics, setTopics] = useState('');
  const publish = usePublish(() => repository.createQuestion({ title: title.trim(), body: body.trim(), topics: parseTopics(topics) }));
  const ready = title.trim().length >= 5;

  return (
    <Page>
      <Stack.Screen
        options={{
          headerRight: () => <Button small variant="primary" label="Ask" disabled={!ready} loading={publish.isPending} onPress={() => publish.mutate(undefined)} />,
        }}
      />
      <KindSwitch current="question" />
      <Field label="Question" value={title} onChangeText={setTitle} placeholder="What do you want to know?" maxLength={180} autoFocus />
      <Field label="Details" value={body} onChangeText={setBody} placeholder="Give people the context." multiline />
      <Field label="Topics" value={topics} onChangeText={setTopics} placeholder="physics, cycling" autoCapitalize="none" hint="Separate with commas, up to five." />
      <SheetAction variant="primary" label="Ask" disabled={!ready} loading={publish.isPending} onPress={() => publish.mutate(undefined)} />
      <ErrorNote error={publish.error} />
    </Page>
  );
}
