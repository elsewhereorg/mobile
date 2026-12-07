import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { persistOptions, queryClient } from './query/client';
import { ServerProvider } from './server-context';

/**
 * App-wide providers: gestures, persisted query cache and the chosen server.
 * The content repository is provided per server by the root layout once one is chosen.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <ServerProvider>{children}</ServerProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
