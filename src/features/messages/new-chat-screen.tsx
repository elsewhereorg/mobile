import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useRepository } from '@/core/api/repository-context';
import { appKeys } from '@/core/query/app-queries';
import { Avatar } from '@/ui/avatar';
import { ErrorNote, ListRow, Page, SearchField } from '@/ui/kit';
import { usePalette } from '@/ui/theme';
import { chatHref } from '../navigation/links';

/** Pick a person; opens the existing conversation with them or starts one. */
export function NewChatScreen() {
  const p = usePalette();
  const repository = useRepository();
  const client = useQueryClient();
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query.trim());
  const people = useQuery({ queryKey: appKeys.people(deferred), queryFn: () => repository.searchPeople(deferred) });
  const start = useMutation({
    mutationFn: (id: string) => repository.startConversation([id]),
    onSuccess: (conversation) => {
      void client.invalidateQueries({ queryKey: appKeys.conversations });
      router.dismiss();
      router.push(chatHref(conversation.id));
    },
  });

  return (
    <Page>
      <View style={{ paddingTop: 8 }}>
        <SearchField value={query} onChangeText={setQuery} placeholder="Search people" autoFocus />
      </View>
      <ErrorNote error={start.error ?? people.error} />
      {people.isPending ? <ActivityIndicator color={p.textTertiary} /> : null}
      <View>
        {(people.data ?? []).map((person, i, all) => (
          <ListRow
            key={person.id}
            title={person.displayName}
            subtitle={`@${person.handle}${person.bio ? ` · ${person.bio}` : ''}`}
            left={<Avatar author={person} size={40} />}
            right={start.isPending && start.variables === person.id ? <ActivityIndicator color={p.textTertiary} /> : undefined}
            onPress={() => start.mutate(person.id)}
            last={i === all.length - 1}
          />
        ))}
      </View>
    </Page>
  );
}
