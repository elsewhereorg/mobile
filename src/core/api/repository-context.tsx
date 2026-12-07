import { createContext, useContext, type ReactNode } from 'react';

import { config } from '../config';
import { MockAppRepository } from '../mocks/mock-app-repository';
import type { AppRepository } from './app-repository';
import { ApiClient } from './client';
import { HttpAppRepository, TokenStore } from './http-app-repository';

export function createDefaultRepository(): AppRepository {
  if (config.useMocks) return new MockAppRepository({ latencyMs: config.mockLatencyMs });
  const tokens = new TokenStore();
  // Assigned below; the client's 401 handler needs the repository's refresh().
  let repository: HttpAppRepository | null = null;
  const api = new ApiClient({
    baseUrl: config.apiUrl,
    getAccessToken: tokens.get,
    onUnauthorized: () => repository?.refresh() ?? Promise.resolve(false),
    // Django's CSRF check on HTTPS requires a Referer/Origin it trusts; the API's own origin always is.
    defaultHeaders: { Referer: `${config.apiUrl}/`, Origin: config.apiUrl },
  });
  repository = new HttpAppRepository(api, tokens);
  return repository;
}

const RepositoryContext = createContext<AppRepository | null>(null);

export function RepositoryProvider({ repository, children }: { repository: AppRepository; children: ReactNode }) {
  return <RepositoryContext.Provider value={repository}>{children}</RepositoryContext.Provider>;
}

export function useRepository(): AppRepository {
  const repo = useContext(RepositoryContext);
  if (!repo) throw new Error('useRepository must be used inside <RepositoryProvider>');
  return repo;
}
