import { createContext, useContext, type ReactNode } from 'react';

import type { AppRepository } from './app-repository';

const RepositoryContext = createContext<AppRepository | null>(null);

export function RepositoryProvider({ repository, children }: { repository: AppRepository; children: ReactNode }) {
  return <RepositoryContext.Provider value={repository}>{children}</RepositoryContext.Provider>;
}

export function useRepository(): AppRepository {
  const repo = useContext(RepositoryContext);
  if (!repo) throw new Error('useRepository must be used inside <RepositoryProvider>');
  return repo;
}
