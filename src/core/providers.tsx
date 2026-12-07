import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useState, type ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { createDefaultRepository, RepositoryProvider } from './api/repository-context';
import { persistOptions, queryClient } from './query/client';

/** App-wide providers: gestures, persisted query cache and the content repository. */
export function AppProviders({ children }: { children: ReactNode }) {
  const [repository] = useState(createDefaultRepository);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <RepositoryProvider repository={repository}>{children}</RepositoryProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
