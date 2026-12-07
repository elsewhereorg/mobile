import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient, type Query } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';

import { ApiError } from '../api/client';
import { config } from '../config';
import { queryPersistStorage } from '../storage/kv';

const DAY = 24 * 60 * 60 * 1000;

/** Bump when ContentNode's shape changes so stale persisted caches are discarded. */
export const CACHE_SCHEMA_VERSION = 'content-v1';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Must be ≥ persister maxAge or restored entries are garbage-collected immediately.
        gcTime: DAY,
        retry: (failureCount, error) =>
          failureCount < 3 && (!(error instanceof ApiError) || error.isRetryable),
      },
      mutations: {
        retry: (failureCount, error) =>
          failureCount < 2 && error instanceof ApiError && error.isNetworkError,
      },
    },
  });
}

export const queryClient = createQueryClient();

const persister = createSyncStoragePersister({
  storage: queryPersistStorage,
  key: 'elsewhere.rq',
  throttleTime: 1_000,
});

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister,
  maxAge: DAY,
  buster: CACHE_SCHEMA_VERSION,
  dehydrateOptions: {
    // Persist successful content queries only; opt out per query with meta.persist = false.
    // Mock data lives in memory and resets each launch, so a persisted cache would show stale content.
    shouldDehydrateQuery: (query: Query) =>
      !config.useMocks &&
      query.state.status === 'success' &&
      query.queryKey[0] === 'content' &&
      query.meta?.persist !== false,
  },
};
