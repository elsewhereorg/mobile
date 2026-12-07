import { router, Stack } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { View } from 'react-native';

import { useNodeList } from '@/core/query/app-queries';
import { Button, SearchField } from '@/ui/kit';
import { NodeList } from '../feed/components/node-list';
import { to } from '../navigation/links';

/** Web `/blogs`: published articles across Elsewhere, searchable, with a Write entry point. */
export function BlogsScreen() {
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim());
  const list = useNodeList('articles', { query: q }, (repo, cursor) => repo.listArticles({ cursor, query: q }));
  return (
    <>
      <Stack.Screen options={{ title: 'Blogs', headerRight: () => <Button small icon="feather" label="Write" onPress={() => router.push(to('/write'))} /> }} />
      <NodeList
        list={list}
        header={
          <View style={{ paddingTop: 8, paddingBottom: 4 }}>
            <SearchField value={query} onChangeText={setQuery} placeholder="Search articles" />
          </View>
        }
        emptyTitle={q ? 'No articles match' : 'No articles yet'}
        emptyBody="Write the first one in Studio."
      />
    </>
  );
}
